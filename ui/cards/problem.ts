/** What a card says when it cannot read its device: a refusal in words, anything else as it came. */
export const deviceProblem = (error: Error): string => /access denied/i.test(error.message) ? 'Whoever looks at this dashboard may not read this device.' : error.message;
