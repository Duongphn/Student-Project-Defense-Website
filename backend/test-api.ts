/**
 * ThesisCore API — Comprehensive Test Script
 * Run: npx ts-node test-api.ts
 */

const BASE = 'http://localhost:5000/api';
const UNIQUE = Date.now();
const TEST_USER = { name: 'Test User', email: `test_${UNIQUE}@example.com`, password: 'Test123456', university: 'HUST', major: 'CNTT', projectTitle: 'Test Thesis', englishLevel: 'intermediate' };

let accessToken = '';
let refreshTokenVal = '';
let userId = '';
let qaSessionId = '';
let passed = 0;
let failed = 0;

async function req(method: string, path: string, body?: any, token?: string): Promise<{status: number; data: any}> {
  const headers: any = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const opts: any = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  const data: any = await (res as any).json();
  return { status: res.status, data };
}

function assert(name: string, condition: boolean, detail = '') {
  if (condition) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.log(`  ❌ ${name} ${detail}`); }
}

async function run() {
  console.log('\n🧪 ThesisCore API Test Suite\n' + '━'.repeat(50));

  // ===== 1. HEALTH =====
  console.log('\n📌 1. Health Check');
  const h = await req('GET', '/health');
  assert('GET /health returns 200', h.status === 200);
  assert('Response has success=true', h.data.success === true);
  assert('Message is correct', h.data.message === 'ThesisCore API is running');

  // ===== 2. AUTH - REGISTER =====
  console.log('\n📌 2. Auth — Register');
  const reg = await req('POST', '/auth/register', TEST_USER);
  assert('POST /auth/register returns 201', reg.status === 201);
  assert('Returns user object', !!reg.data.data?.user);
  assert('Returns accessToken', !!reg.data.data?.accessToken);
  assert('Returns refreshToken', !!reg.data.data?.refreshToken);
  assert('User email matches', reg.data.data?.user?.email === TEST_USER.email);
  assert('User name matches', reg.data.data?.user?.name === TEST_USER.name);
  accessToken = reg.data.data?.accessToken || '';
  refreshTokenVal = reg.data.data?.refreshToken || '';
  userId = reg.data.data?.user?.id || '';

  // Duplicate register
  const dup = await req('POST', '/auth/register', TEST_USER);
  assert('Duplicate register returns 409', dup.status === 409);

  // Invalid register
  const badReg = await req('POST', '/auth/register', { email: 'bad', password: '1' });
  assert('Invalid register returns 400', badReg.status === 400);

  // ===== 3. AUTH - LOGIN =====
  console.log('\n📌 3. Auth — Login');
  const login = await req('POST', '/auth/login', { email: TEST_USER.email, password: TEST_USER.password });
  assert('POST /auth/login returns 200', login.status === 200);
  assert('Returns user + tokens', !!login.data.data?.user && !!login.data.data?.accessToken);
  accessToken = login.data.data?.accessToken || accessToken;
  refreshTokenVal = login.data.data?.refreshToken || refreshTokenVal;

  // Wrong password
  const wrongPw = await req('POST', '/auth/login', { email: TEST_USER.email, password: 'wrong' });
  assert('Wrong password returns 401', wrongPw.status === 401);

  // Non-existent email
  const noUser = await req('POST', '/auth/login', { email: 'no@exist.com', password: '123456' });
  assert('Non-existent user returns 401', noUser.status === 401);

  // ===== 4. AUTH - REFRESH TOKEN =====
  console.log('\n📌 4. Auth — Refresh Token');
  const refresh = await req('POST', '/auth/refresh', { refreshToken: refreshTokenVal });
  assert('POST /auth/refresh returns 200', refresh.status === 200);
  assert('Returns new accessToken', !!refresh.data.data?.accessToken);
  accessToken = refresh.data.data?.accessToken || accessToken;

  const badRefresh = await req('POST', '/auth/refresh', { refreshToken: 'invalid_token' });
  assert('Invalid refresh token returns 401', badRefresh.status === 401);

  // ===== 5. USER PROFILE =====
  console.log('\n📌 5. User Profile');
  const profile = await req('GET', '/users/me', undefined, accessToken);
  assert('GET /users/me returns 200', profile.status === 200);
  assert('Profile has name', profile.data.data?.name === TEST_USER.name);
  assert('Profile has no password field', !profile.data.data?.password);
  assert('Profile has no refreshToken field', !profile.data.data?.refreshToken);

  // Update profile
  const update = await req('PUT', '/users/me', { name: 'Updated Name', major: 'SE' }, accessToken);
  assert('PUT /users/me returns 200', update.status === 200);
  assert('Name updated', update.data.data?.name === 'Updated Name');
  assert('Major updated', update.data.data?.major === 'SE');

  // Change password
  const changePw = await req('PUT', '/users/me/password', { currentPassword: TEST_USER.password, newPassword: 'NewPass123' }, accessToken);
  assert('PUT /users/me/password returns 200', changePw.status === 200);

  // Login with new password
  const loginNew = await req('POST', '/auth/login', { email: TEST_USER.email, password: 'NewPass123' });
  assert('Login with new password works', loginNew.status === 200);
  accessToken = loginNew.data.data?.accessToken || accessToken;

  // Wrong current password
  const badChangePw = await req('PUT', '/users/me/password', { currentPassword: 'wrong', newPassword: 'x' }, accessToken);
  assert('Wrong current password returns 400', badChangePw.status === 400);

  // Unauthorized access
  const noAuth = await req('GET', '/users/me');
  assert('No token returns 401', noAuth.status === 401);

  // ===== 6. DOCUMENTS =====
  console.log('\n📌 6. Documents');
  const docs = await req('GET', '/documents', undefined, accessToken);
  assert('GET /documents returns 200', docs.status === 200);
  assert('Documents is an array', Array.isArray(docs.data.data));

  // ===== 7. Q&A SIMULATOR =====
  console.log('\n📌 7. Q&A Simulator');
  const qaGen = await req('POST', '/qa/generate', { count: 3, difficulty: 'mixed' }, accessToken);
  assert('POST /qa/generate returns 201', qaGen.status === 201);
  assert('Session has questions array', Array.isArray(qaGen.data.data?.questions));
  assert('Has 3 questions', qaGen.data.data?.questions?.length === 3);
  qaSessionId = qaGen.data.data?._id || '';

  // Submit answer
  const submit = await req('POST', `/qa/sessions/${qaSessionId}/submit`, { questionIndex: 0, answer: 'This is my test answer about the research problem and methodology.' }, accessToken);
  assert('POST /qa/sessions/:id/submit returns 200', submit.status === 200);
  assert('Returns grading with aiScore', typeof submit.data.data?.grading?.aiScore === 'number');
  assert('Returns criteria array', Array.isArray(submit.data.data?.grading?.criteria));
  assert('Has 4 criteria', submit.data.data?.grading?.criteria?.length === 4);
  assert('Returns aiFeedback', typeof submit.data.data?.grading?.aiFeedback === 'string');
  assert('Returns betterAnswer', typeof submit.data.data?.grading?.betterAnswer === 'string');
  assert('Returns sessionStats', !!submit.data.data?.sessionStats);

  // Submit second answer
  const submit2 = await req('POST', `/qa/sessions/${qaSessionId}/submit`, { questionIndex: 1, answer: 'Another answer about literature review.' }, accessToken);
  assert('Second answer submission works', submit2.status === 200);
  assert('answeredCount is 2', submit2.data.data?.sessionStats?.answeredCount === 2);

  // Get sessions
  const sessions = await req('GET', '/qa/sessions', undefined, accessToken);
  assert('GET /qa/sessions returns 200', sessions.status === 200);
  assert('Sessions is array', Array.isArray(sessions.data.data));
  assert('Has at least 1 session', sessions.data.data?.length >= 1);

  // Get single session
  const session = await req('GET', `/qa/sessions/${qaSessionId}`, undefined, accessToken);
  assert('GET /qa/sessions/:id returns 200', session.status === 200);
  assert('Session has questions', Array.isArray(session.data.data?.questions));

  // Invalid question index
  const badSubmit = await req('POST', `/qa/sessions/${qaSessionId}/submit`, { questionIndex: 99, answer: 'test' }, accessToken);
  assert('Invalid questionIndex returns 400', badSubmit.status === 400);

  // ===== 8. ENGLISH LEARNING =====
  console.log('\n📌 8. English Learning');
  const vocab = await req('GET', '/english/vocabulary', undefined, accessToken);
  assert('GET /english/vocabulary returns 200', vocab.status === 200);
  assert('Vocabulary is array', Array.isArray(vocab.data.data));
  assert('Has vocabulary words', vocab.data.data?.length > 0);

  // Filter by level
  const vocabBasic = await req('GET', '/english/vocabulary?level=basic', undefined, accessToken);
  assert('Filter by level=basic works', vocabBasic.status === 200);
  const allBasic = vocabBasic.data.data?.every((w: any) => w.level === 'basic');
  assert('All returned words are basic', allBasic);

  // Filter by category
  const vocabBiz = await req('GET', '/english/vocabulary?category=business', undefined, accessToken);
  assert('Filter by category=business works', vocabBiz.status === 200);
  const allBiz = vocabBiz.data.data?.every((w: any) => w.category === 'business');
  assert('All returned words are business', allBiz);

  // Phrases
  const phrases = await req('GET', '/english/phrases', undefined, accessToken);
  assert('GET /english/phrases returns 200', phrases.status === 200);
  assert('Phrases is array', Array.isArray(phrases.data.data));
  assert('Has phrases', phrases.data.data?.length > 0);
  assert('Phrase has english/vietnamese/situation', phrases.data.data[0]?.english && phrases.data.data[0]?.vietnamese && phrases.data.data[0]?.situation);

  // Progress
  const progress = await req('GET', '/english/progress', undefined, accessToken);
  assert('GET /english/progress returns 200', progress.status === 200);
  assert('Progress has totalWords', typeof progress.data.data?.totalWords === 'number');
  assert('Progress has percentage', typeof progress.data.data?.percentage === 'number');

  // Learn a word
  const learn = await req('POST', '/english/progress', { word: 'thesis' }, accessToken);
  assert('POST /english/progress returns 200', learn.status === 200);
  assert('Learned word is tracked', learn.data.data?.learnedWords?.includes('thesis'));

  // Learn duplicate (should not add twice)
  const learnDup = await req('POST', '/english/progress', { word: 'thesis' }, accessToken);
  assert('Duplicate word not added twice', learnDup.data.data?.learnedWords?.filter((w: string) => w === 'thesis').length === 1);

  // ===== 9. AI ANALYSIS =====
  console.log('\n📌 9. AI Analysis');
  const noAnalysis = await req('GET', '/analysis/latest', undefined, accessToken);
  assert('No analysis yet returns 404', noAnalysis.status === 404);

  // ===== 10. DASHBOARD =====
  console.log('\n📌 10. Dashboard');
  const stats = await req('GET', '/dashboard/stats', undefined, accessToken);
  assert('GET /dashboard/stats returns 200', stats.status === 200);
  assert('Stats has documents count', typeof stats.data.data?.documents === 'number');
  assert('Stats has qaCount', typeof stats.data.data?.qaCount === 'number');
  assert('Stats has vocabCount', typeof stats.data.data?.vocabCount === 'number');
  assert('Stats has totalVocab', typeof stats.data.data?.totalVocab === 'number');
  assert('Stats has streak', typeof stats.data.data?.streak === 'number');
  assert('vocabCount is 1 (learned thesis)', stats.data.data?.vocabCount === 1);

  const history = await req('GET', '/dashboard/score-history', undefined, accessToken);
  assert('GET /dashboard/score-history returns 200', history.status === 200);
  assert('Score history is array', Array.isArray(history.data.data));

  const skills = await req('GET', '/dashboard/skills', undefined, accessToken);
  assert('GET /dashboard/skills returns 200', skills.status === 200);
  assert('Skills has 5 items', skills.data.data?.length === 5);
  assert('Skills include Nội dung', skills.data.data?.some((s: any) => s.name === 'Nội dung'));

  const activities = await req('GET', '/dashboard/activities', undefined, accessToken);
  assert('GET /dashboard/activities returns 200', activities.status === 200);
  assert('Activities is array', Array.isArray(activities.data.data));

  // ===== 11. AUTH - LOGOUT =====
  console.log('\n📌 11. Auth — Logout');
  const logout = await req('POST', '/auth/logout', {}, accessToken);
  assert('POST /auth/logout returns 200', logout.status === 200);

  // ===== 12. 404 ROUTE =====
  console.log('\n📌 12. Edge Cases');
  const notFound = await req('GET', '/nonexistent');
  assert('Unknown route returns 404', notFound.status === 404);

  // ===== SUMMARY =====
  console.log('\n' + '━'.repeat(50));
  console.log(`\n📊 Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
  console.log(failed === 0 ? '\n🎉 ALL TESTS PASSED!\n' : '\n⚠️  Some tests failed!\n');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => { console.error('❌ Test runner error:', err); process.exit(1); });
