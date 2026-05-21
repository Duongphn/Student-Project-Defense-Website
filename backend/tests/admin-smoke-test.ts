import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env';
import { User } from '../src/models/User';

async function main() {
  await mongoose.connect(env.MONGODB_URI);
  console.log('Connected to MongoDB');

  // Find or create an admin test user
  const TEST_EMAIL = 'admin-smoke@test.local';
  let user = await User.findOne({ email: TEST_EMAIL });
  if (!user) {
    const hashedPassword = await bcrypt.hash('SmokeTest123!', 12);
    user = await User.create({
      name: 'Smoke Admin',
      email: TEST_EMAIL,
      password: hashedPassword,
      university: 'Test Univ',
      isAdmin: true,
    });
    console.log('Created admin user:', user._id);
  } else {
    user.isAdmin = true;
    user.isLocked = false;
    await user.save();
    console.log('Updated admin user:', user._id);
  }

  // Generate JWT
  const accessToken = jwt.sign(
    { userId: String(user._id), isAdmin: true },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions
  );

  console.log('USERID=' + String(user._id));
  console.log('TOKEN=' + accessToken);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
