import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

const API_KEY_STORAGE = 'gemini-api-key';
const MODEL = 'gemini-3.5-flash-lite';

const PROMPT =
  'Extract all text from this image exactly as written. Preserve line breaks. ' +
  'Do not translate, summarize or explain. If there is no text, return an empty string.';

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

@Injectable({ providedIn: 'root' })
export class GeminiOcrService {
  private readonly http = inject(HttpClient);

  private readonly languageNames: Record<string, string> = {
    ja: 'Japanese',
    en: 'English',
    th: 'Thai',
    'zh-CN': 'Chinese (Simplified)',
    auto: 'the detected language',
  };

  apiKey = localStorage.getItem(API_KEY_STORAGE) ?? '';

  setApiKey(key: string): void {
    this.apiKey = key.trim();
    if (this.apiKey) {
      localStorage.setItem(API_KEY_STORAGE, this.apiKey);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  }

  async recognize(dataUrl: string): Promise<string> {
    if (!this.apiKey) {
      throw new Error('missing-gemini-api-key');
    }

    const { mime, data } = this.splitDataUrl(dataUrl);

    const response = await firstValueFrom(
      this.http.post<GeminiResponse>(this.endpoint(), {
        contents: [
          {
            parts: [
              { text: PROMPT },
              { inline_data: { mime_type: mime, data } },
            ],
          },
        ],
      })
    );

    return this.extractText(response);
  }

  async translate(text: string, source: string, target: string): Promise<string> {
    if (!this.apiKey) {
      throw new Error('missing-gemini-api-key');
    }

    const sourceName = this.languageNames[source] ?? source;
    const targetName = this.languageNames[target] ?? target;
    const prompt =
      `Translate the following text from ${sourceName} to ${targetName}. ` +
      `Return only the translation, without explanations.\n\n${text}`;

    const response = await firstValueFrom(
      this.http.post<GeminiResponse>(this.endpoint(), {
        contents: [{ parts: [{ text: prompt }] }],
      })
    );

    return this.extractText(response);
  }

  private endpoint(): string {
    return `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${this.apiKey}`;
  }

  private extractText(response: GeminiResponse): string {
    return (response.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('')
      .trim();
  }

  private splitDataUrl(dataUrl: string): { mime: string; data: string } {
    const [header, base64] = dataUrl.split(',');
    const mime = /data:([^;]+)/.exec(header ?? '')?.[1] ?? 'image/png';
    return { mime, data: base64 ?? '' };
  }
}
