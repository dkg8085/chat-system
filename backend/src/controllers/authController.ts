import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from '../services/authService';

const authService = new AuthService();
const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(72),
});
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const register = async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid input', errors: parsed.error.flatten() });
  }

  try {
    const result = await authService.register(
      parsed.data.name,
      parsed.data.email,
      parsed.data.password,
    );
    return res.status(201).json(result);
  } catch (error) {
    return res.status(409).json({ message: error instanceof Error ? error.message : 'Registration failed' });
  }
};

export const login = async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid input' });
  }

  try {
    const result = await authService.login(parsed.data.email, parsed.data.password);
    return res.json(result);
  } catch (error) {
    return res.status(401).json({ message: error instanceof Error ? error.message : 'Login failed' });
  }
};

export const me = (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  return res.json({ id: req.user.id, name: req.user.name, email: req.user.email });
};
