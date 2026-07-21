import jwt from 'jsonwebtoken'; import { env } from '../config/env.js';
export const signToken = id => jwt.sign({ id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
export const cookieOptions = { httpOnly:true, sameSite:'lax', secure:env.NODE_ENV==='production', maxAge:7*24*60*60*1000 };
