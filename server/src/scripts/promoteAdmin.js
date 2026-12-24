import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run promote-admin -- user@example.com');
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/accessable');
  const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { returnDocument: 'after' });
  if (!user) {
    console.error(`No account found for ${email}. Create the account first, then promote it.`);
    process.exitCode = 1;
  } else {
    console.log(`Administrator access granted to ${user.email}. Sign out and back in to refresh the profile.`);
  }
} catch (error) {
  console.error(`Could not promote account: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
