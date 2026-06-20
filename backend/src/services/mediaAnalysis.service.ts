import fs from 'fs';
import path from 'path';
import { FileState, GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { MediaAnalysisResult } from '../types/mediaAnalysis';
import { createUnavailableMediaAnalysis, normalizeMediaAnalysisPayload } from './mediaAnalysis.normalizer';
import { resolveUploadedFilePath } from '../utils/uploadPaths';
import { logger } from '../config/logger';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const VIDEO_MIME_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parsePositiveInt(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
    }),
  ]);
}

function resolveUploadPath(fileUrl: string): string {
  return resolveUploadedFilePath(fileUrl);
}

function getMimeType(filePath: string): string | undefined {
  return VIDEO_MIME_TYPES[path.extname(filePath).toLowerCase()];
}

function readBoxHeader(fd: number, offset: number, fileSize: number) {
  const header = Buffer.alloc(16);
  const bytesRead = fs.readSync(fd, header, 0, 16, offset);
  if (bytesRead < 8) return undefined;

  const size32 = header.readUInt32BE(0);
  const type = header.toString('ascii', 4, 8);
  let size = size32;
  let headerSize = 8;

  if (size32 === 1) {
    if (bytesRead < 16) return undefined;
    const high = header.readUInt32BE(8);
    const low = header.readUInt32BE(12);
    size = high * 2 ** 32 + low;
    headerSize = 16;
  } else if (size32 === 0) {
    size = fileSize - offset;
  }

  if (size < headerSize || offset + size > fileSize) return undefined;
  return { type, size, headerSize };
}

function readMvhdDuration(fd: number, contentOffset: number, boxSize: number): number | undefined {
  const buffer = Buffer.alloc(Math.min(40, boxSize));
  const bytesRead = fs.readSync(fd, buffer, 0, buffer.length, contentOffset);
  if (bytesRead < 24) return undefined;

  const version = buffer.readUInt8(0);
  if (version === 1) {
    if (bytesRead < 32) return undefined;
    const timescale = buffer.readUInt32BE(20);
    const duration = buffer.readUInt32BE(24) * 2 ** 32 + buffer.readUInt32BE(28);
    return timescale > 0 ? duration / timescale : undefined;
  }

  const timescale = buffer.readUInt32BE(12);
  const duration = buffer.readUInt32BE(16);
  return timescale > 0 ? duration / timescale : undefined;
}

function estimateMp4DurationSeconds(filePath: string): number | undefined {
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.mp4' && ext !== '.mov') return undefined;

  const stat = fs.statSync(filePath);
  const fd = fs.openSync(filePath, 'r');
  try {
    let offset = 0;
    while (offset < stat.size) {
      const box = readBoxHeader(fd, offset, stat.size);
      if (!box) return undefined;

      if (box.type === 'moov') {
        let childOffset = offset + box.headerSize;
        const moovEnd = offset + box.size;
        while (childOffset < moovEnd) {
          const child = readBoxHeader(fd, childOffset, moovEnd);
          if (!child) return undefined;
          if (child.type === 'mvhd') {
            return readMvhdDuration(fd, childOffset + child.headerSize, child.size - child.headerSize);
          }
          childOffset += child.size;
        }
        return undefined;
      }

      offset += box.size;
    }
  } finally {
    fs.closeSync(fd);
  }

  return undefined;
}

async function waitForActiveFile(fileName: string, timeoutMs: number) {
  const startedAt = Date.now();
  let current = await ai.files.get({ name: fileName });

  while (current.state === FileState.PROCESSING) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error('Video file processing timed out');
    }
    await sleep(2000);
    current = await ai.files.get({ name: fileName });
  }

  if (current.state === FileState.FAILED) {
    throw new Error(current.error?.message || 'Video file processing failed');
  }

  return current;
}

function buildPrompt(documentName: string): string {
  return `Analyze this uploaded student presentation video for AI Analysis.

Return only valid JSON. Do not include markdown.

Rules:
- Detect speech language as one of: vi, en, mixed, unknown.
- Transcribe Vietnamese and English speech as accurately as possible.
- Speech, visual, and eye-contact/gaze values are estimates. Do not overstate certainty.
- If audio is missing, face is not visible, lighting is poor, or quality is too low, use warnings and leave uncertain fields absent.
- If the video appears longer than ${env.MAX_VIDEO_DURATION_SECONDS} seconds, add a warning about the configured duration guideline.
- LANGUAGE: Write ALL qualitative comments and warnings in Vietnamese — every "*Comment" field, "pauseRate", "attentionConsistency", "limitations", and "warnings" entry. Keep the verbatim "transcript" in its original spoken language.
- TONE: Write qualitative comments like a warm, supportive coach talking directly to the student — friendly, encouraging, and in plain language. Address the student naturally (e.g. "Bạn nói..."), avoid cold/robotic phrasing, and when noting something to improve, be gentle and give a concrete, actionable tip.

File name: ${documentName}

JSON shape:
{
  "source": "video_upload",
  "languageDetected": "vi|en|mixed|unknown",
  "transcript": "Full transcript if available",
  "transcriptSummary": "Short summary of the speech content",
  "transcriptConfidence": 0.0,
  "durationEstimateSeconds": 0,
  "speech": {
    "speakingSpeedWpm": 0,
    "pauseRate": "Short qualitative pause-rate comment",
    "fillerWordCount": 0,
    "fillerWords": ["um"],
    "pronunciationComment": "Comment on clarity/pronunciation",
    "voiceVariationComment": "Comment on vocal variety"
  },
  "visual": {
    "facePresenceRate": 0.0,
    "postureStability": "stable|mostly stable|unstable|unknown",
    "gestureLevel": "low|moderate|high|unknown",
    "lightingQuality": "good|acceptable|poor|unknown",
    "bodyLanguageComment": "Brief comment"
  },
  "gaze": {
    "eyeContactRate": 0.0,
    "lookAwayEvents": 0,
    "attentionConsistency": "Brief estimate",
    "confidence": 0.0,
    "limitations": ["Estimate based on face/eye direction only"]
  },
  "warnings": []
}`;
}

export class MediaAnalysisService {
  static async analyzeVideoUpload(document: any): Promise<MediaAnalysisResult | undefined> {
    if (document?.type !== 'video') {
      return undefined;
    }

    try {
      const filePath = resolveUploadPath(document.fileUrl);
      const mimeType = getMimeType(filePath);

      if (!mimeType) {
        return createUnavailableMediaAnalysis(['File is not a supported video format for media analysis.']);
      }

      if (!fs.existsSync(filePath)) {
        return createUnavailableMediaAnalysis(['Uploaded video file was not found on the server.']);
      }

      const stat = fs.statSync(filePath);
      const maxVideoFileSize = parsePositiveInt(env.MAX_VIDEO_ANALYSIS_FILE_SIZE, 209715200);
      if (stat.size > maxVideoFileSize) {
        return createUnavailableMediaAnalysis([
          `Video exceeds the configured analysis size limit (${maxVideoFileSize} bytes). Upload a shorter or compressed video.`,
        ]);
      }

      const maxDurationSeconds = parsePositiveInt(env.MAX_VIDEO_DURATION_SECONDS, 600);
      const durationSeconds = estimateMp4DurationSeconds(filePath);
      if (durationSeconds !== undefined && durationSeconds > maxDurationSeconds) {
        return createUnavailableMediaAnalysis([
          `Video duration is about ${Math.round(durationSeconds)} seconds, above the configured analysis limit (${maxDurationSeconds} seconds). Upload a shorter video.`,
        ]);
      }

      const timeoutMs = parsePositiveInt(env.MEDIA_ANALYSIS_TIMEOUT_MS, 180000);
      const uploadedFile = await withTimeout(
        ai.files.upload({
          file: filePath,
          config: {
            mimeType,
            displayName: document.name || path.basename(filePath),
          },
        }),
        timeoutMs,
        'Video upload to AI provider'
      );

      if (!uploadedFile.name) {
        throw new Error('AI provider did not return an uploaded file name');
      }

      try {
        const activeFile = await waitForActiveFile(uploadedFile.name, timeoutMs);
        if (!activeFile.uri) {
          throw new Error('AI provider did not return a usable uploaded file URI');
        }

        const response = await withTimeout(
          ai.models.generateContent({
            model: env.MEDIA_ANALYSIS_MODEL,
            contents: [
              {
                fileData: {
                  fileUri: activeFile.uri,
                  mimeType: activeFile.mimeType || mimeType,
                },
              },
              { text: buildPrompt(document.name || path.basename(filePath)) },
            ],
            config: { responseMimeType: 'application/json' },
          }),
          timeoutMs,
          'Video media analysis'
        );

        // Phòng trường hợp model bọc JSON trong markdown fence dù prompt cấm — lột bỏ
        // trước khi parse để không mất cả phân tích chỉ vì ```json ... ```.
        const rawText = (response.text || '{}').trim();
        const cleaned = rawText.startsWith('```')
          ? rawText.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim()
          : rawText;
        return normalizeMediaAnalysisPayload(JSON.parse(cleaned));
      } finally {
        try {
          await ai.files.delete({ name: uploadedFile.name });
        } catch (deleteError: any) {
          logger.error({ err: deleteError }, 'Failed to delete uploaded video from AI provider');
        }
      }
    } catch (error: any) {
      logger.error({ err: error }, 'Media analysis failed');
      return createUnavailableMediaAnalysis([
        `Media analysis could not be completed: ${error?.message || 'Unknown error'}`,
      ]);
    }
  }
}
