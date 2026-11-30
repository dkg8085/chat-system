import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';

export class AuthService {
  async register(name: string, email: string, password: string) {
    const existing = await User.findOne({ where: { email } });
    if (existing) throw new Error('Email is already registered');
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash });
    return { user: this.publicUser(user), token: this.token(user) };
  }

  async login(email: string, password: string) {
    const user = await User.findOne({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new Error('Invalid email or password');
    }
    return { user: this.publicUser(user), token: this.token(user) };
  }

  private token(user: User) {
    return jwt.sign({ userId: user.id }, env.jwtSecret, { expiresIn: '7d' });
  }

  private publicUser(user: User) {
    return { id: user.id, name: user.name, email: user.email };
  }
}
