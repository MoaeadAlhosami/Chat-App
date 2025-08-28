// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - morgan types may be missing in some environments
import morgan from 'morgan';
export const httpLogger = morgan('combined');
