/**
@module /utils/numericFormatter
*/

/**
@function formatNumericValue

@description
The formatNumericValue method will attempt to format params.newValue or params.value as localeString by passing the formatterParams to the localeString() method.

0 must be 0.

NULL is a number and must be parsed as float to be not a number [!isNaN].

The prefix and suffix are concatenated with the localString as params.stringValue.

Unless the formatterParams are NULL the mapp.language property will be assigned as locale for the localeString.

The maximumFractionDigits will be set to 0 for integer type params.

The maximumFractionDigits can be configured as params.round property.

@param {Object} params The config object argument.
@property {String} params.suffix Suffix appended to stringValue.
@property {String} params.prefix Prefix prepended to stringValue.
@property {Object} params.formatterParams Configuration for the localeString creation.
@property {String} [params.type] "integer" type params must be formatted with maximumFractionDigits=0.
@property {Integer} [params.round] The round value will be assigned as maximumFractionDigits for the localeString options argument.

@returns {string} The concatenated stringValue.
*/
export function formatNumericValue(params) {
  // suffix and prefix should be empty string if undefined.
  params.prefix ??= '';
  params.suffix ??= '';

  // numericValue must not be a number if either value is null.
  const numericValue =
    params.newValue !== undefined
      ? Number.parseFloat(params.newValue)
      : Number.parseFloat(params.value);

  params.localeString = '';

  if (params.formatterParams === undefined) {
    // Assign default formatterParams.
    params.formatterParams = {
      locale: mapp.language,
    };
  }

  if (params.formatterParams !== null) {
    // Assign the browser language as locale if not provided in formatterParams, otherwise use mapp.language.
    // The locale is assigned for a null value too, so an edit of an initially empty input is unformatted with the locale.
    params.formatterParams.locale ??= navigator.language || mapp.language;
  }

  if (params.formatterParams === null && !Number.isNaN(Number(numericValue))) {
    // Assign numericValue as string if formatterParams are null.
    params.localeString = numericValue.toString();
  } else if (!Number.isNaN(Number(numericValue))) {
    params.formatterParams.options ??= {};

    // "integer" type values must not have fraction digits.
    // params.round is nullish-coalesced so a round of 0 is respected rather than treated as unset.
    params.formatterParams.options.maximumFractionDigits ??=
      params.round ?? (params.type === 'integer' ? 0 : 2);

    // Format a numeric value into a localized string representation
    params.localeString = new Intl.NumberFormat(
      params.formatterParams.locale,
      params.formatterParams.options,
    ).format(numericValue);
  }

  // The trailing fraction character will be store by the unformatStringvalue method if present.
  params.lastCharacter ||= '';

  // The lastCharacter starts with the decimal separator. It must not be appended to a localeString with a fraction, eg. 5,00 with minimumFractionDigits: 2 in de-DE.
  if (
    params.lastCharacter &&
    params.localeString.includes(params.lastCharacter[0])
  ) {
    params.lastCharacter = '';
  }

  params.stringValue = `${params.prefix}${params.localeString}${params.lastCharacter}${params.suffix}`;

  return params.stringValue;
}

/**
 * Unformats a string value by removing prefix, suffix, and locale-specific formatting.
 *
 * @function unformatStringValue
 * @description
 * This function removes the specified prefix and suffix from the input string,
 * then unformats the remaining value based on the provided locale settings.
 * It handles locale-specific decimal separators and removes non-numeric characters.
 * The minus sign of the locale and the Unicode minus sign (U+2212) are normalised to an ASCII hyphen-minus before non-numeric characters are removed, so a negative value keeps its sign.
 * The remaining characters must form a single number, with or without a locale. A malformed value, eg. 1.2.3 or 1-2, returns NaN rather than a truncated number.
 * A trailing decimal separator or 0 fraction is stored as params.lastCharacter, which is deleted for any other stringValue.
 *
 * @param {Object} params - The configuration object.
 * @param {string} params.stringValue - The input string to be unformatted.
 * @param {string} [params.prefix] - Prefix to be removed from stringValue.
 * @param {string} [params.suffix] - Suffix to be removed from stringValue.
 * @param {Object} [params.formatterParams] - Configuration for locale-specific formatting.
 * @param {string} [params.formatterParams.locale] - The locale to use for unformatting (e.g., 'en-US', 'de-DE').
 *
 * @returns {number|null} The numeric value extracted from the stringValue, null if the input is empty, or NaN if it is not a number.
 */
export function unformatStringValue(params) {
  // A trailing decimal separator is preserved only for the current stringValue.
  delete params.lastCharacter;

  if (!params.stringValue) return null;

  let stringValue = params.stringValue;

  if (params.prefix) {
    // Remove prefix string.
    stringValue = stringValue.replace(params.prefix, '');
  }

  if (params.suffix) {
    // Remove suffix string.
    stringValue = stringValue.replace(params.suffix, '');
  }

  if (stringValue === '') return null;

  // The Unicode minus sign must not be removed with the non-numeric characters, eg. −5 must stay negative.
  let normalisedValue = stringValue.replaceAll('\u2212', '-');

  if (params.formatterParams?.locale) {
    // Get the parts of a formatted negative number with a group and decimal separator.
    const parts = new Intl.NumberFormat(
      params.formatterParams.locale,
    ).formatToParts(-10000.1);

    const partValue = (type) => parts.find((part) => part.type === type)?.value;

    const minusSign = partValue('minusSign');
    const thousandSeperator = partValue('group');
    const decimalSeperator = partValue('decimal');

    // Replace the locale-specific minus sign with an ASCII hyphen-minus.
    if (minusSign) {
      normalisedValue = normalisedValue.replaceAll(minusSign, '-');
    }

    // Remove the locale-specific thousand separator.
    if (thousandSeperator) {
      normalisedValue = normalisedValue.replaceAll(thousandSeperator, '');
    }

    // Replace every locale-specific decimal separator with a standard period. More than one decimal separator makes the value invalid.
    normalisedValue = normalisedValue.replaceAll(decimalSeperator, '.');

    // Preserve fraction character at end of stringValue
    if (stringValue.endsWith(decimalSeperator)) {
      params.lastCharacter = decimalSeperator;
    }

    // Preserve 0 fraction at end of stringValue
    if (stringValue.endsWith(decimalSeperator + 0)) {
      params.lastCharacter = decimalSeperator + 0;
    }
  }

  // Remove any non-numeric characters, except for period and minus sign
  const cleanedValue = normalisedValue.replace(/[^\d.-]/g, '');

  // The whole cleaned string must be a number, eg. 1.2.3 is NaN and not truncated to 1.2.
  return cleanedValue === '' ? Number.NaN : Number(cleanedValue);
}
