import { TextProcessingConfig } from '../types/TextProcessingConfig';

const isTexts = (list: unknown) => Array.isArray(list) && list.every(text => typeof text === 'string');

/**
 * Validate text processing structure
 */
export const validateTextProcessing = (config: any): config is TextProcessingConfig => {
    return !!config &&
           typeof config === 'object' &&
           isTexts(config.filterOutWords) &&
           isTexts(config.filterOutQuotes) &&
           isTexts(config.cutOffSeparators)
};
