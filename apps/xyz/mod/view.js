/**
## /view

The XYZ View API module export the view method required to request application views from the workspace.

View templates maybe localised and must be requested from the languageTemplates utility module.

@requires /utils/logger
@requires /utils/languageTemplates
@requires /utils/processEnv
@requires /utils/vendorAssets

@module /view
*/

import languageTemplates from './utils/languageTemplates.js';
import logger from './utils/logger.js';
import vendorAssets from './utils/vendorAssets.js';

/**
@function view
@async

@description
The View API method will request a view [template] from the languageTemplates module method.

Only string values with whitelisted characters can be substituted in view templates.

The optional params.msg string property may have a languageTemplate which should be assigned to the params string before the substitution of template variables.

The view [template] is a HTML string. Template variables defined within a set of brackets `{{var}}` will be substituted with params property values before the view string is sent from the HTTP Response object.

Third party library URLs in the view are replaced by the [vendorAssets]{@link module:/utils/vendorAssets} method if configured.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {Object} [req.params] Request params.
@property {string} [params.template="default_view"] The view template reference.
@property {string} [params.msg] The view template reference.
@property {Object} [params.user] Requesting user.
*/
export default async function view(req, res) {
  Object.assign(req.params, req._params);

  // Property values in the params object will be substituted in the view template.
  const params = {};

  Object.keys(req.params)
    .filter((key) => typeof req.params[key] === 'string')
    // filter out params properties containing characters which are not whitelisted.
    .filter((key) => /^[A-Za-z0-9_-]*$/.exec(req.params[key]))
    .forEach((key) => (params[key] = req.params[key]));

  // The default_view is assumed without an implicit template value.
  params.template ??= 'default_view';

  params.dir = xyzEnv.DIR;

  params.authPath = xyzEnv.AUTH_PATH;

  params.login = (xyzEnv.PRIVATE || xyzEnv.PUBLIC) && 'true';

  params.title = xyzEnv.TITLE;

  params.language ??= req.params.user?.language;

  // Test ISO629 language param.
  if (!/^[a-z]{2}$/.test(params.language)) {
    // Assign English as default language.
    params.language = 'en';
  }

  // Assign view_template flag to return Error.message on failed lookup.
  params.view_template = true;

  const template = await languageTemplates(params);

  if (template instanceof Error) {
    res.status(400).send(template.message);
    return;
  }

  if (req.params.msg) {
    // Check for languageTemplate for a message to be displayed in the template.
    params.msg = await languageTemplates({
      language: req.params.language,
      template: req.params.msg,
    });
  }

  // Susbtitute template variables with string properties in params.
  const view = template.replace(
    /{{2}([A-Za-z][A-Za-z0-9]*)}{2}/g,
    (matched) => {
      // regex matches {{ or }}
      return params[matched.replace(/(^{{)|(}}$)/g, '')] || '';
    },
  );

  res.send(vendorAssets(view));
}
