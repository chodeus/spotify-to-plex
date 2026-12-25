import { join } from 'node:path';
import { DEFAULT_TEXT_PROCESSING } from '../config/default-config';
import { TextProcessingConfig } from '../types/TextProcessingConfig';
import { savedOrDefault } from './savedOrDefault';
import { updateTextProcessing } from './updateTextProcessing';

const TEXT_PROCESSING_FILE = 'text-processing.json';

export async function getTextProcessing(storageDir: string) {
    return savedOrDefault<TextProcessingConfig>(join(storageDir, TEXT_PROCESSING_FILE), DEFAULT_TEXT_PROCESSING, () => updateTextProcessing(storageDir, DEFAULT_TEXT_PROCESSING));
}
