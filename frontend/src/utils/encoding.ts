/**
 * Utility functions for handling filename encoding issues
 */

/**
 * Fix corrupted UTF-8 filenames that were incorrectly read as Latin1
 * This happens when UTF-8 bytes are interpreted as Latin1 characters
 */
export function fixCorruptedFilename(filename: string): string {
  if (!filename) return filename;
  
  // Check if the filename contains corruption indicators
  if (filename.includes('Ø') || filename.includes('Ù') || filename.includes('Û')) {
    try {
      // Convert from Latin1 to UTF-8 using Buffer
      const fixed = Buffer.from(filename, 'latin1').toString('utf8');
      
      // If the result still contains corruption indicators, return original
      if (fixed.includes('') || fixed.includes('\x1E')) {
        console.warn('Buffer conversion produced invalid characters, using original');
        return filename;
      }
      
      console.log('Fixed corrupted filename:', { original: filename, fixed });
      return fixed;
    } catch (e) {
      console.warn('Failed to fix corrupted filename:', e);
      return filename;
    }
  }
  
  return filename;
}

/**
 * Safely encode filename for URL parameters
 */
export function encodeFilename(filename: string): string {
  if (!filename) return '';
  return encodeURIComponent(fixCorruptedFilename(filename));
}

/**
 * Safely decode filename from URL parameters
 */
export function decodeFilename(filename: string): string {
  if (!filename) return '';
  try {
    return fixCorruptedFilename(decodeURIComponent(filename));
  } catch (e) {
    console.warn('Failed to decode filename:', e);
    return fixCorruptedFilename(filename);
  }
}

/**
 * Test if a filename is corrupted
 */
export function isCorruptedFilename(filename: string): boolean {
  return !!(filename && (filename.includes('Ø') || filename.includes('Ù') || filename.includes('Û')));
}
