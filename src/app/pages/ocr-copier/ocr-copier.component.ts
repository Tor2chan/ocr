import { Component, HostListener, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { CropAction, CropDialogComponent, CropResult } from '../../components/crop-dialog/crop-dialog.component';
import { OcrService } from '../../services/ocr.service';
import { MangaOcrService } from '../../services/manga-ocr.service';
import { TyphoonOcrService } from '../../services/typhoon-ocr.service';
import { GeminiOcrService } from '../../services/gemini-ocr.service';
import { TranslationService } from '../../services/translation.service';

@Component({
  selector: 'app-ocr-copier',
  standalone: true,
  imports: [CommonModule, FormsModule, CropDialogComponent],
  templateUrl: './ocr-copier.component.html',
  styleUrls: ['./ocr-copier.component.scss'],
})
export class OcrCopierComponent implements OnDestroy {
  readonly ocrLanguages = [
    { code: 'jpn', label: 'ญี่ปุ่น (MangaOCR)' },
    { code: 'jpn_tess', label: 'ญี่ปุ่น' },
    { code: 'tha', label: 'ไทย (Typhoon)' },
    { code: 'tha_tess', label: 'ไทย' },
    { code: 'gemini', label: 'Gemini' },
    { code: 'eng', label: 'อังกฤษ' },
    { code: 'chi_sim', label: 'จีน' },
  ];

  readonly targetLanguages = [
    { code: 'th', label: 'ไทย' },
    { code: 'en', label: 'อังกฤษ' },
    { code: 'ja', label: 'ญี่ปุ่น' },
    { code: 'zh-CN', label: 'จีน' },
  ];

  private readonly languageLabels: Record<string, string> = {
    th: 'ไทย',
    en: 'อังกฤษ',
    ja: 'ญี่ปุ่น',
    'zh-CN': 'จีน',
    auto: 'อัตโนมัติ',
  };

  ocrLang = 'jpn';
  targetLang = 'th';
  showCropDialog = false;
  croppedImage = '';
  cropAction: CropAction = 'none';
  menuOpen = false;

  ocrText = '';
  ocrError = '';
  ocrStatus = '';
  ocrProgress = 0;
  isOcrRunning = false;
  copied = false;
  settingsOpen = false;

  translatedText = '';
  translationError = '';
  isTranslating = false;
  translationEnabled = false;

  private copiedTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private ocrSvc: OcrService,
    private mangaOcrSvc: MangaOcrService,
    public typhoonSvc: TyphoonOcrService,
    public geminiSvc: GeminiOcrService,
    private translationSvc: TranslationService
  ) {}

  // The OCR language choice doubles as the translation source language.
  get sourceLang(): string {
    switch (this.ocrLang) {
      case 'jpn':
      case 'jpn_tess':
        return 'ja';
      case 'tha':
      case 'tha_tess':
        return 'th';
      case 'eng':
        return 'en';
      case 'chi_sim':
        return 'zh-CN';
      default:
        return 'auto';
    }
  }

  get sourceLabel(): string {
    return this.languageLabels[this.sourceLang] ?? this.sourceLang;
  }

  get targetLabel(): string {
    return this.languageLabels[this.targetLang] ?? this.targetLang;
  }

  // Keep English letters readable when the main language isn't English.
  get effectiveOcrLang(): string {
    switch (this.ocrLang) {
      case 'tha_tess':
        return 'tha+eng';
      case 'jpn_tess':
        return 'jpn+eng';
      case 'eng':
        return 'eng';
      default:
        return `${this.ocrLang}+eng`;
    }
  }

  ngOnDestroy(): void {
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    void this.ocrSvc.terminate();
  }

  setOcrLang(event: Event): void {
    this.ocrLang = (event.target as HTMLSelectElement).value;
  }

  setTargetLang(event: Event): void {
    this.targetLang = (event.target as HTMLSelectElement).value;
  }

  async translateWithGoogle(): Promise<void> {
    await this.runTranslation((text, source, target) =>
      this.translationSvc.translateText(text, { source, target })
    );
  }

  async translateWithGemini(): Promise<void> {
    await this.runTranslation((text, source, target) =>
      this.geminiSvc.translate(text, source, target)
    );
  }

  private async runTranslation(
    translate: (text: string, source: string, target: string) => Promise<string>
  ): Promise<void> {
    const text = this.ocrText.trim();
    this.translationError = '';

    if (!text) {
      this.translationError = 'ยังไม่มีข้อความให้แปล';
      return;
    }

    this.isTranslating = true;
    this.translatedText = '';
    try {
      this.translatedText = await translate(text, this.sourceLang, this.targetLang);
    } catch (error) {
      this.translationError = this.describeError(error);
    } finally {
      this.isTranslating = false;
    }
  }

  openCrop(): void {
    this.cropAction = 'none';
    this.menuOpen = false;
    this.showCropDialog = true;
  }

  startCapture(): void {
    this.cropAction = 'capture';
    this.menuOpen = false;
    this.showCropDialog = true;
  }

  startPaste(): void {
    this.cropAction = 'paste';
    this.menuOpen = false;
    this.showCropDialog = true;
  }

  startFile(): void {
    this.cropAction = 'file';
    this.menuOpen = false;
    this.showCropDialog = true;
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.menuOpen = false;
  }

  onDialogClosed(): void {
    this.showCropDialog = false;
    this.cropAction = 'none';
  }

  async onCropped(result: CropResult): Promise<void> {
    this.showCropDialog = false;
    this.cropAction = 'none';
    this.croppedImage = result.dataUrl;
    await this.runOcr(result.dataUrl);
  }

  saveTyphoonKey(event: Event): void {
    this.typhoonSvc.setApiKey((event.target as HTMLInputElement).value);
  }

  saveGeminiKey(event: Event): void {
    this.geminiSvc.setApiKey((event.target as HTMLInputElement).value);
  }

  // Re-run OCR on the same image after changing the language.
  async reread(): Promise<void> {
    if (!this.croppedImage || this.isOcrRunning) return;
    await this.runOcr(this.croppedImage);
  }

  async copyText(): Promise<void> {
    const text = this.ocrText;
    if (!text.trim()) return;

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }

    this.copied = true;
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => (this.copied = false), 1500);
  }

  private async runOcr(image: string): Promise<void> {
    this.isOcrRunning = true;
    this.ocrError = '';
    this.ocrProgress = 0;
    this.ocrStatus = 'กำลังเตรียม OCR...';
    this.copied = false;

    try {
      let recognized: string;

      if (this.ocrLang === 'jpn') {
        this.ocrStatus = 'กำลังอ่านด้วย MangaOCR...';
        recognized = await this.mangaOcrSvc.recognize(image);
      } else if (this.ocrLang === 'tha') {
        this.ocrStatus = 'กำลังอ่านภาษาไทยด้วย Typhoon OCR...';
        recognized = await this.typhoonSvc.recognize(image);
      } else if (this.ocrLang === 'gemini') {
        this.ocrStatus = 'กำลังอ่านด้วย Gemini...';
        recognized = await this.geminiSvc.recognize(image);
      } else {
        const result = await this.ocrSvc.recognize(image, this.effectiveOcrLang, (progress) => {
          this.ocrProgress = Math.round((progress.progress ?? 0) * 100);
          this.ocrStatus = this.thaiStatus(progress.status);
        });
        recognized = this.tidyOcrText(result.text);
      }

      if (!recognized) {
        this.ocrText = '';
        this.ocrError = 'ไม่พบข้อความในพื้นที่ที่เลือก ลองครอปใหม่หรือเปลี่ยนภาษา OCR';
        return;
      }

      this.ocrText = recognized;
    } catch (error) {
      this.ocrError = this.describeError(error);
    } finally {
      this.isOcrRunning = false;
      this.ocrStatus = '';
    }
  }

  // Tesseract inserts spaces between CJK characters – remove them for cleaner text.
  private tidyOcrText(text: string): string {
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/([\u3000-\u9fff\uff00-\uffef]) +(?=[\u3000-\u9fff\uff00-\uffef])/g, '$1')
      .trim();
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'เชื่อมต่อ OCR service ไม่ได้ – ต้องเปิด MangaOCR service (port 8000) และมีอินเทอร์เน็ตสำหรับ Typhoon';
      }
      if (error.status === 401 || error.status === 403) {
        return 'API key ไม่ถูกต้องหรือหมดอายุ';
      }
      if (error.status === 429) {
        return 'ถูกจำกัดจำนวนครั้ง (rate limit) – รอสักครู่แล้วลองใหม่';
      }
      if (error.status === 503) {
        return 'โมเดล AI ไม่พร้อมให้บริการชั่วคราว – ลองใหม่อีกครั้ง';
      }
      return `OCR service ตอบกลับผิดพลาด (${error.status})`;
    }
    if (error instanceof Error) {
      if (error.message === 'missing-typhoon-api-key') {
        return 'ยังไม่ได้ใส่ Typhoon API key – ใส่ได้ใน “ตั้งค่า API”';
      }
      if (error.message === 'missing-gemini-api-key') {
        return 'ยังไม่ได้ใส่ Gemini API key – ใส่ได้ใน “ตั้งค่า API”';
      }
    }
    return 'อ่านข้อความไม่สำเร็จ – ลองครอปใหม่หรือเปลี่ยนภาษา OCR';
  }

  private thaiStatus(status: string): string {
    const labels: Record<string, string> = {
      'loading tesseract core': 'กำลังโหลด OCR engine',
      'initializing tesseract': 'กำลังเริ่มต้น OCR',
      'loading language traineddata': 'กำลังโหลดข้อมูลภาษา',
      'initializing api': 'กำลังเตรียมระบบ',
      'recognizing text': 'กำลังอ่านข้อความจากภาพ',
    };
    return labels[status] ?? status;
  }
}
