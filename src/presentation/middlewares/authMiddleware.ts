import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import jwksClient from "jwks-rsa";
import dotenv from "dotenv";
dotenv.config();

const client = jwksClient({
  jwksUri: `https://cognito-idp.${process.env.COGNITO_REGION}.amazonaws.com/${process.env.COGNITO_USER_POOL_ID!}/.well-known/jwks.json`,
});

async function getSigningKey(kid: string): Promise<string> {
  return new Promise((resolve, reject) => {
    client.getSigningKey(kid, (err, key) => {
      if (err || !key) return reject(err || new Error("Chave não encontrada"));
      resolve(key.getPublicKey());
    });
  });
}

export const authMiddleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization!;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ message: "Token obrigatório" });
    }

    const token = authHeader.split(" ")[1];
    const decodedHeader = jwt.decode(token, { complete: true }) as any;

    if (!decodedHeader?.header?.kid) {
      res.status(400).json({ message: "Token sem 'kid' no header" });
    }

    const publicKey = await getSigningKey(decodedHeader.header.kid);

    const decoded = jwt.verify(token, publicKey, { algorithms: ["RS256"] }) as JwtPayload;

    if (decoded.aud !== process.env.COGNITO_CLIENT_ID!) {
      res.status(403).json({ message: "Token não pertence a este cliente" });
    }

    (req as any).user = decoded;
    next();
  } catch (error) {
    console.error("Erro ao validar token:", error);
    res.status(401).json({ message: "Token inválido" });
  }
};
