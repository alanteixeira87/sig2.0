import { BadRequestException, Injectable } from "@nestjs/common";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";

@Injectable()
export class StorageService {
  private readonly root = process.env.UPLOAD_DIR ?? "./uploads";
  private readonly allowedMimeTypes = new Set(["image/png", "image/jpeg", "application/pdf", "text/plain", "application/zip"]);
  private readonly maxSize = 10 * 1024 * 1024;

  async save(file: Express.Multer.File) {
    if (!this.allowedMimeTypes.has(file.mimetype)) throw new BadRequestException("Tipo de arquivo não permitido.");
    if (file.size > this.maxSize) throw new BadRequestException("Arquivo acima do limite de 10MB.");
    await mkdir(this.root, { recursive: true });
    const fileName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const filePath = join(this.root, fileName);
    await writeFile(filePath, file.buffer);
    return { fileName: file.originalname, filePath, mimeType: file.mimetype, size: file.size };
  }
}
