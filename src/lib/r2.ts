import { getCloudflareContext } from '@opennextjs/cloudflare';
import { validateSvgContent } from './svg-validation';

interface CardAssetsBucket {
    put(
        key: string,
        value: string | Uint8Array,
        options?: { httpMetadata?: { contentType?: string } }
    ): Promise<unknown>;
    delete(key: string): Promise<void>;
}

function getAssetsBucket(): CardAssetsBucket {
    const env = getCloudflareContext().env as unknown as { CARD_ASSETS_BUCKET?: CardAssetsBucket };
    const bucket = env.CARD_ASSETS_BUCKET;
    if (!bucket) {
        throw new Error('CARD_ASSETS_BUCKET binding is not configured');
    }
    return bucket;
}

export type StorageDeletionProvider =
    | 'r2'
    | 'cloudflare-images'
    | 'external'
    | 'data-url'
    | 'empty'
    | 'invalid-url'
    | 'unsupported-managed-url';

export interface StorageDeletionTarget {
    action: 'delete-r2' | 'skip';
    provider: StorageDeletionProvider;
    key?: string;
    reason?: string;
    canDeleteDatabase: boolean;
}

export interface StorageDeletionResult extends StorageDeletionTarget {
    status: 'deleted' | 'skipped' | 'failed';
    url?: string;
    error?: string;
}

const CLEANUP_OWNED_R2_PREFIXES = ['cards/', 'images/', 'videos/'];

function isManagedStorageHost(hostname: string): boolean {
    return hostname === 'celeprime.com' || hostname.endsWith('.celeprime.com');
}

export function classifyStorageUrl(fileUrl: string | null | undefined): StorageDeletionTarget {
    if (!fileUrl) {
        return {
            action: 'skip',
            provider: 'empty',
            reason: 'No storage URL provided',
            canDeleteDatabase: true,
        };
    }

    if (fileUrl.startsWith('data:')) {
        return {
            action: 'skip',
            provider: 'data-url',
            reason: 'Inline data URL has no remote object to delete',
            canDeleteDatabase: true,
        };
    }

    let parsedUrl: URL;
    try {
        parsedUrl = new URL(fileUrl);
    } catch {
        return {
            action: 'skip',
            provider: 'invalid-url',
            reason: 'Storage URL is not a valid URL',
            canDeleteDatabase: true,
        };
    }

    if (!isManagedStorageHost(parsedUrl.hostname)) {
        return {
            action: 'skip',
            provider: 'external',
            reason: 'URL is not managed by this storage cleanup',
            canDeleteDatabase: true,
        };
    }

    const key = parsedUrl.pathname.replace(/^\/+/, '');

    if (key.startsWith('cdn-cgi/imagedelivery/')) {
        return {
            action: 'skip',
            provider: 'cloudflare-images',
            reason: 'Cloudflare Images deletion is not enabled for this cleanup job',
            canDeleteDatabase: false,
        };
    }

    if (CLEANUP_OWNED_R2_PREFIXES.some(prefix => key.startsWith(prefix))) {
        return {
            action: 'delete-r2',
            provider: 'r2',
            key,
            canDeleteDatabase: true,
        };
    }

    return {
        action: 'skip',
        provider: 'unsupported-managed-url',
        reason: 'Managed URL is outside cleanup-owned prefixes',
        canDeleteDatabase: false,
    };
}

export async function uploadSvgToR2(svgContent: string, cardId: string, createdAt: Date): Promise<string> {
    // Also guards edited cards and legacy uploads, which bypass generation.
    validateSvgContent(svgContent);
    try {
        const bucket = getAssetsBucket();
        // 使用 UTC 时间来保持一致性
        const year = createdAt.getUTCFullYear()
        const month = String(createdAt.getUTCMonth() + 1).padStart(2, '0')
        const day = String(createdAt.getUTCDate()).padStart(2, '0')
        
        // 构建存储路径：cards/年/月/日/cardId.svg
        const key = `cards/${year}/${month}/${day}/${cardId}.svg`
        
        await bucket.put(key, svgContent, {
            httpMetadata: { contentType: 'image/svg+xml' },
        });

        return `https://store.celeprime.com/${key}`;
    } catch (error) {
        console.error('R2 upload error details:', error);
        throw new Error(`Failed to upload to R2: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

export async function deleteR2ObjectByUrl(fileUrl: string | null | undefined): Promise<void> {
    const result = await deleteStoredObjectByUrl(fileUrl);
    if (result.status === 'failed') {
        console.error('R2 delete error:', result.error);
    }
}

export async function deleteStoredObjectByUrl(fileUrl: string | null | undefined): Promise<StorageDeletionResult> {
    const target = classifyStorageUrl(fileUrl);

    if (target.action === 'skip') {
        return {
            ...target,
            status: 'skipped',
            url: fileUrl || undefined,
        };
    }

    try {
        const bucket = getAssetsBucket();
        await bucket.delete(target.key!);
        return {
            ...target,
            status: 'deleted',
            url: fileUrl || undefined,
        };
    } catch (error) {
        return {
            ...target,
            status: 'failed',
            url: fileUrl || undefined,
            error: error instanceof Error ? error.message : 'Unknown error',
        };
    }
}

export async function uploadImageToR2(imageBuffer: Buffer, taskId: string): Promise<string> {
  try {
      const bucket = getAssetsBucket();
      const now = new Date();
      const year = now.getUTCFullYear();
      const month = String(now.getUTCMonth() + 1).padStart(2, '0');
      const day = String(now.getUTCDate()).padStart(2, '0');
      
      const key = `images/${year}/${month}/${day}/${taskId}.png`;
      
      await bucket.put(key, imageBuffer, {
          httpMetadata: { contentType: 'image/png' },
      });

      return `https://store.celeprime.com/${key}`;
  } catch (error) {
      console.error('R2 image upload error:', error);
      // 如果上传失败，返回data URL作为备选
      const base64 = imageBuffer.toString('base64');
      return `data:image/png;base64,${base64}`;
  }
}

/** Persist provider images without the rate-limited Cloudflare Images API. */
export async function uploadGeneratedImageToR2(url: string, taskId: string): Promise<string> {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Image download failed: ${response.status}`);
    const contentType = response.headers.get('content-type')?.split(';')[0].trim();
    const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
    const extension = contentType && extensions[contentType];
    if (!extension) throw new Error('Provider returned an unsupported image type');
    // A stable task key makes retries overwrite the same asset.
    const key = `images/generated/${encodeURIComponent(taskId)}.${extension}`;
    await getAssetsBucket().put(key, new Uint8Array(await response.arrayBuffer()), {
        httpMetadata: { contentType },
    });
    return `https://store.celeprime.com/${key}`;
}

// upload video to r2
export async function uploadVideoToR2(url: string, taskId: string): Promise<string> {
  try {
    const bucket = getAssetsBucket();
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');

    const key = `videos/${year}/${month}/${day}/${taskId}.mp4`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Video download failed: ${response.status}`);
    }
    const videoBuffer = Buffer.from(await response.arrayBuffer());

    await bucket.put(key, videoBuffer, {
        httpMetadata: { contentType: 'video/mp4' },
    });
    
    return `https://store.celeprime.com/${key}`;
  } catch (error) {
    console.error('R2 video upload error:', error);
    throw new Error(`Failed to upload video to R2: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Uploads an image directly to Cloudflare Images via URL
 * @param imageUrl The URL of the image to upload
 * @param metadata Optional metadata to attach to the image
 * @param requireSignedURLs Whether the image requires signed URLs for access
 * @returns The Cloudflare Images response with image ID and variant URLs
 */
export async function uploadToCloudflareImages(
    imageUrl: string,
    metadata?: Record<string, any>,
    requireSignedURLs = false
  ): Promise<string> {
    const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
    const CF_API_TOKEN = process.env.CF_API_TOKEN;
    const CF_HASH_CODE = process.env.CF_HASH_CODE;
  
    if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
      throw new Error('Missing required Cloudflare Images configuration environment variables');
    }
  
    try {
      const formData = new FormData();
      formData.append('url', imageUrl);
      
      if (metadata) {
        formData.append('metadata', JSON.stringify(metadata));
      }
      
      formData.append('requireSignedURLs', String(requireSignedURLs));
      
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/images/v1`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${CF_API_TOKEN}`,
          },
          body: formData,
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ errors: [{ message: response.statusText }] }));
        throw new Error(`Cloudflare Images API error: ${JSON.stringify(errorData.errors)}`);
      }
      
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(`Cloudflare Images upload failed: ${JSON.stringify(data.errors)}`);
      }

      const cf_url = `https://store.celeprime.com/cdn-cgi/imagedelivery/${CF_HASH_CODE}/${data.result.id}/public`;
      
      return cf_url;
    } catch (error) {
      console.error('Cloudflare Images upload error:', error);
      throw new Error(`Failed to upload to Cloudflare Images: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

/**
 * Uploads a base64 image to Cloudflare Images
 * @param base64Data The base64 string of the image (without data:image prefix)
 * @param metadata Optional metadata to attach to the image
 * @param requireSignedURLs Whether the image requires signed URLs for access
 * @returns The Cloudflare Images response with image ID and variant URLs
 */
export async function uploadBase64ToCloudflareImages(
    base64Data: string,
    metadata?: Record<string, any>,
    requireSignedURLs = false
  ): Promise<string> {
    const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID;
    const CF_API_TOKEN = process.env.CF_API_TOKEN;
    const CF_HASH_CODE = process.env.CF_HASH_CODE;
  
    if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
      throw new Error('Missing required Cloudflare Images configuration environment variables');
    }
  
    try {
      // Convert base64 to blob
      const byteCharacters = Buffer.from(base64Data, 'base64');
      const blob = new Blob([byteCharacters], { type: 'image/png' });
      
      const formData = new FormData();
      formData.append('file', blob, 'image.png');
      
      if (metadata) {
        formData.append('metadata', JSON.stringify(metadata));
      }
      
      formData.append('requireSignedURLs', String(requireSignedURLs));
      
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/images/v1`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${CF_API_TOKEN}`,
          },
          body: formData,
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ errors: [{ message: response.statusText }] }));
        throw new Error(`Cloudflare Images API error: ${JSON.stringify(errorData.errors)}`);
      }
      
      const data = await response.json();
      
      if (!data.success) {
        throw new Error(`Cloudflare Images upload failed: ${JSON.stringify(data.errors)}`);
      }

      const cf_url = `https://store.celeprime.com/cdn-cgi/imagedelivery/${CF_HASH_CODE}/${data.result.id}/public`;
      
      return cf_url;
    } catch (error) {
      console.error('Cloudflare Images upload error:', error);
      throw new Error(`Failed to upload to Cloudflare Images: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }



  /**
   * 通过Base64字符串上传图片
   * @param base64Data 图片的Base64字符串 (不包含data:image/...;base64, 前缀)
   * @param mimeType 图片的MIME类型 (e.g., 'image/png')
   * @param metadata 元数据
   * @param customId 自定义图片ID
   * @returns 上传结果
   */
  export async function uploadCloudinaryFromBase64(base64Data: string, mimeType: string, metadata?: Record<string, string>, customId?: string): Promise<{ id: string; uploadedAt: string; url: string }> {
    try {
      console.log('CloudinaryImages: Starting image upload from Base64');
      
      const formData = new FormData();
      // Cloudinary expects the data URI format for base64 uploads
      formData.append('file', `data:${mimeType};base64,${base64Data}`);
      formData.append('upload_preset', process.env.CLOUDINARY_UPLOAD_PRESET!);
      
      // Add API key and timestamp (if available)
      if (process.env.CLOUDINARY_API_KEY) {
        const timestamp = Math.round(new Date().getTime() / 1000);
        formData.append('timestamp', timestamp.toString());
        formData.append('api_key', process.env.CLOUDINARY_API_KEY); // Note: API Secret is needed for signing, but Cloudflare Workers often handle this differently or use unsigned uploads
        // In a secure server environment, you would compute and append a signature:
        // const signature = computeSignature({ public_id, timestamp, ...other_params }, this.CLOUDINARY_API_SECRET);
        // formData.append('signature', signature);
      }
      
      // If a custom ID is provided, add it to the request
      if (customId) {
        formData.append('public_id', customId);
      }
      
      // Add metadata
      if (metadata) {
        // Cloudinary can use context parameter for metadata
        const contextPairs = Object.entries(metadata)
          .map(([key, value]) => `${key}=${value}`)
          .join('|');
        if (contextPairs) {
          formData.append('context', contextPairs);
        }
        
        // If metadata includes folder, handle separately
        if (metadata.folder) {
          formData.append('folder', metadata.folder);
        }
      }

      const response = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/auto/upload`, {
        method: 'POST',
        body: formData
      });

      console.log(`CloudinaryImages: Base64 upload response status: ${response.status} ${response.statusText}`);
      
      if (!response.ok) {
        const errorData = await response.json();
        console.error('CloudinaryImages: Base64 upload failed', errorData);
        throw new Error(`Failed to upload image from Base64: ${JSON.stringify(errorData)}`);
      }

      const result = await response.json() as { 
        public_id: string; 
        created_at: string;
        secure_url: string;
      };
      
      console.log(`CloudinaryImages: Base64 upload successful, image ID: ${result.public_id}`);
      
      return {
        id: result.public_id,
        uploadedAt: result.created_at,
        url: result.secure_url
      };
    } catch (error) {
      console.error('CloudinaryImages: Error during Base64 upload:', error);
      throw error instanceof Error ? error : new Error('Unknown error during image Base64 upload');
    }
  }
