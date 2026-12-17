import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CropDialogComponent, CropResult } from '../../components/crop-dialog/crop-dialog.component';
import { OcrProgress, OcrService } from '../../services/ocr.service';

@Component({
  selector: 'app-ocr-copier',
  standalone: true,
  imports: [CommonModule, FormsModule, CropDialogComponent],
  templateUrl: './ocr-copier.component.html',
  styleUrls: ['./ocr-copier.component.scss'],
})
export class OcrCopierComponent implements OnDestroy {
  readonly ocrLanguages = [
    { code: 'jpn', label: 'ญี่ปุ่น' },
    { code: 'eng', label: 'อังกฤษ' },
    { code: 'tha', label: 'ไทย' },
    { code: 'chi_sim', label: 'จีน' },
  ];

  ocrLang = 'jpn';
  showCropDialog = false;
  croppedImage = '';

  ocrText = '';
  ocrError = '';
  ocrStatus = '';
  ocrProgress = 0;
  isOcrRunning = false;
  copied = false;

  private copiedTimer?: ReturnType<typeof setTimeout>;

  constructor(private ocrSvc: OcrService) {}

  // Keep English letters readable when the main language isn't English.
  get effectiveOcrLang(): string {
    return this.ocrLang === 'eng' ? 'eng' : `${this.ocrLang}+eng`;
  }

  ngOnDestroy(): void {
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    void this.ocrSvc.terminate();
  }

  setOcrLang(event: Event): void {
    this.ocrLang = (event.target as HTMLSelectElement).value;
  }

  openCrop(): void {
    this.showCropDialog = true;
  }

  async onCropped(result: CropResult): Promise<void> {
    this.showCropDialog = false;
    this.croppedImage = result.dataUrl;
    await this.runOcr(result.dataUrl);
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
      const result = await this.ocrSvc.recognize(image, this.effectiveOcrLang, (progress) => {
        this.ocrProgress = Math.round((progress.progress ?? 0) * 100);
        this.ocrStatus = this.thaiStatus(progress.status);
      });

      if (!result.text) {
        this.ocrText = '';
        this.ocrError = 'ไม่พบข้อความในพื้นที่ที่เลือก ลองครอปใหม่หรือเปลี่ยนภาษา OCR';
        return;
      }

      this.ocrText = result.text;
    } catch {
      this.ocrError = 'อ่านข้อความไม่สำเร็จ – ลองครอปใหม่หรือเปลี่ยนภาษา OCR';
    } finally {
      this.isOcrRunning = false;
      this.ocrStatus = '';
    }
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
