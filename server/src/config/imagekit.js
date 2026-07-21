import ImageKit from '@imagekit/nodejs'; import { env } from './env.js';
export const getImagekit=()=>new ImageKit({ privateKey:env.IMAGEKIT_PRIVATE_KEY, publicKey:env.IMAGEKIT_PUBLIC_KEY, urlEndpoint:env.IMAGEKIT_URL_ENDPOINT });
