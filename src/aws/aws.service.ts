import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { BadRequestApiException } from '../common/exceptions/exception.js';

export interface UploadedProfileFile {
    buffer: Buffer;
    mimetype: string;
    originalname: string;
    size: number;
}

@Injectable()
export class AwsService {

    private readonly logger = new Logger(AwsService.name);

    private readonly region =
        process.env.AWS_S3_REGION ??
        process.env.AWS_REGION ??
        process.env.AWS_DEFAULT_REGION ??
        'us-east-1';

    private readonly bucketName = this.requireEnv('AWS_S3_BUCKET_NAME');
    private readonly endpoint = process.env.AWS_S3_ENDPOINT?.trim();
    private readonly publicBaseUrl = process.env.AWS_S3_PUBLIC_BASE_URL?.trim();



    private readonly s3Client = new S3Client({
        region: this.region,
        credentials: {
            accessKeyId: this.requireEnv('AWS_S3_ACCESS_KEY'),
            secretAccessKey: this.requireEnv('AWS_S3_SECRET_KEY'),
        },
        ...(this.endpoint ? { endpoint: this.endpoint, forcePathStyle: true } : {}),
    });



    async uploadProfilePicture(
        file: UploadedProfileFile,
        username: string,
    ): Promise<string> {
        const key = this.buildKey('profiles', username, file.originalname);
        const url = await this.uploadObject(file, key);
        this.logger.log('profile picture uploaded to cloud successfully');
        return url;
    }

    async uploadArticleImage(
        file: UploadedProfileFile,
        username: string,
    ): Promise<string> {
        const key = this.buildKey('articles', username, file.originalname);
        const url = await this.uploadObject(file, key);
        this.logger.log('article cover image uploaded to cloud successfully');
        return url;
    }


    private async uploadObject(
        file: UploadedProfileFile,
        key: string,
    ): Promise<string> {
        if (!file || file.buffer.length === 0) {
            throw new BadRequestApiException('File is required', 'MISSING_FILE');
        }

        try {
            await this.s3Client.send(
                new PutObjectCommand({
                    Bucket: this.bucketName,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype || 'application/octet-stream',
                }),
            );

            if (this.publicBaseUrl) {
                return `${this.publicBaseUrl.replace(/\/+$/, '')}/${key}`;
            }

            return `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${key}`;
        } catch (error) {
            this.logger.error(`S3 upload failed for key ${key}`, error as Error);
            throw new BadRequestApiException(
                `Failed to upload file to S3: ${(error as Error).message}`,
                'S3_UPLOAD_FAILED',
            );
        }
    }


    private buildKey(
        folder: 'profiles' | 'articles',
        username: string,
        originalname: string,
    ): string {
        const safeUsername = username.replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeName = path
            .basename(originalname || 'upload.jpg')
            .replace(/[^a-zA-Z0-9._-]/g, '_');
        return `${folder}/${safeUsername}_${crypto.randomUUID()}_${safeName}`;
    }


    private requireEnv(key: string): string {
        const value = process.env[key]?.trim();
        if (!value) {
            throw new BadRequestApiException(
                `Missing required environment variable: ${key}`,
                'CONFIG_ERROR',
            );
        }
        return value;
    }
}
