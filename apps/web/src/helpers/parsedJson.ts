/** A text's JSON value, or what is wrong with the text. */
export function parsed(text: string): { value: unknown; mistake: string } {
    try {
        return { value: JSON.parse(text), mistake: '' };
    } catch (error) {
        return { value: undefined, mistake: error instanceof Error ? error.message : String(error) };
    }
}
