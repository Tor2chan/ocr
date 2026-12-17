import { Routes } from '@angular/router';
import { OcrCopierComponent } from './pages/ocr-copier/ocr-copier.component';

export const routes: Routes = [
  {
    path: '',
    component: OcrCopierComponent,
    title: 'OCR Text Copier',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
