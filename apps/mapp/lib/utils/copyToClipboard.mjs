/**
## /utils/copyToClipboard

The utils module expose the clipboard api.

@module /utils/copyToClipboard
*/

/**
@function copyToClipboard
@description
The method writes the string param to the clipboard.

A failure to write to the clipboard, eg. from a denied permission, is logged to the console.

@param {string} text_to_copy string which will be written to clipboard.
@returns {Promise} The promise resolves once the text has been written or the failure logged.
*/
export default function copyToClipboard(text_to_copy) {
  return navigator.clipboard.writeText(text_to_copy).catch(console.error);
}
