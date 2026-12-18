import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { OcrCopierComponent } from './ocr-copier.component';

describe('OcrCopierComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [OcrCopierComponent],
      providers: [provideHttpClient()],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(OcrCopierComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should open the crop dialog', () => {
    const fixture = TestBed.createComponent(OcrCopierComponent);
    fixture.detectChanges();
    fixture.componentInstance.openCrop();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-crop-dialog')).toBeTruthy();
  });

  it('should combine English with non-English OCR languages', () => {
    const fixture = TestBed.createComponent(OcrCopierComponent);
    const component = fixture.componentInstance;

    component.ocrLang = 'jpn';
    expect(component.effectiveOcrLang).toBe('jpn+eng');

    component.ocrLang = 'eng';
    expect(component.effectiveOcrLang).toBe('eng');

    component.ocrLang = 'tha_tess';
    expect(component.effectiveOcrLang).toBe('tha+eng');

    component.ocrLang = 'jpn_tess';
    expect(component.effectiveOcrLang).toBe('jpn+eng');
  });

  it('should use the OCR language as the translation source', () => {
    const fixture = TestBed.createComponent(OcrCopierComponent);
    const component = fixture.componentInstance;

    component.ocrLang = 'jpn';
    expect(component.sourceLang).toBe('ja');

    component.ocrLang = 'tha_tess';
    expect(component.sourceLang).toBe('th');

    component.ocrLang = 'gemini';
    expect(component.sourceLang).toBe('auto');
  });

  it('should keep the full OCR text without truncating it', async () => {
    const fixture = TestBed.createComponent(OcrCopierComponent);
    const component = fixture.componentInstance;
    const longText = 'ก'.repeat(3000);

    // The textarea is bound with ngModel, so the whole value must be kept.
    component.ocrText = longText;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector('#ocr-text') as HTMLTextAreaElement;
    expect(textarea.value.length).toBe(3000);
  });

  it('should hide the translation section until it is enabled', () => {
    const fixture = TestBed.createComponent(OcrCopierComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#translated-text')).toBeFalsy();

    fixture.componentInstance.translationEnabled = true;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#translated-text')).toBeTruthy();
  });
});
