/**
### /ui/elements/toast

Exports the toast element method as mapp.ui.elements.toast()

The spectrum-ui toast is an `<sp-toast>` element appended to the `<sp-theme>` element. The actions are `<sp-button>` elements in the toast action slot.

@module /ui/elements/toast
*/

/**
@function toast

@description
The toast method creates and appends a toast HTMLElement to the document body.

The method returns a promise which will resolve to the value of a button element defined in the actions array.

```js
const toast = mapp.ui.elements.toast({
	logo: "https://geolytix.github.io/public/mapp_v4/emblem.svg",
	content: 'Hello from ui toast!',
	actions: [{
		label: 'Accept',
		value: 'true',
		classlist: 'bold raised accept',
		callback: (e, params) => console.log(e)
	  },
	  {
		label: 'Reject',
		classlist: 'bold raised reject',
		value: 'false',
		callback: (e, params) => console.log(e)
	  }]
});
```

Without any actions provided the toast element will disappear after a timeout params in ms.

@param {Object} params Params for the toast element.
@property {array} [params.actions] An array of action objects to generate toast element buttons.
@property {string} [params.data_id='ui-elements-toast'] The data-id attribute value for the element.
@property {string} [params.logo] A src string for a logo element.
@property {string} [params.timeout=3000] A toast with out action elements will disappear after the timeout in ms.
@property {boolean} [params.close] Ignored; the sp-toast always shows a close button. Closing resolves the promise as undefined.
@property {string} [params.accept] Shorthand for accept button. String value will be used for the label.
@property {string} [params.cancel] Shorthand for cancel button. String value will be used for the label.
@property {string} [params.classlist] list of classes to apply on the button, optional. Example: "raised bold accept".
@property {string} [params.variant='info'] The sp-toast variant: info, positive or negative.
@property {HTMLElement} [params.content] HTML to display in the toast container. Can be text with links etc. Defaults to generic text.
@returns {Promise} The promise will resolve to the value of the button element.
*/
export default function toast(params = {}) {
  params.data_id ??= 'ui-elements-toast';
  params.content ??= 'Set custom HTML content in element configuration.';

  params.actions ??= [];

  if (params.accept) {
    params.actions.push({
      label: typeof params.accept === 'string' ? params.accept : 'Accept',
    });
  }

  if (params.cancel) {
    params.actions.push({
      label: typeof params.accept === 'string' ? params.cancel : 'Cancel',
    });
  }

  params.variant ??= 'info';

  return new Promise((resolve) => {
    const actions = params.actions?.map((action) => {
      // default styling if unset
      action.classlist ??= 'bold raised primary';

      // Use label property as default for value.
      action.value ??= action.label;

      return mapp.utils.html`<sp-button
        slot="action"
        static-color="white"
        treatment="outline"
        size="s"
        class=${action.classlist}
        value=${action.value}
        onclick=${(e) => hide_toast(e, action)}>${action.label}`;
    });

    if (!actions.length) {
      params.timeout ??= 3000;
      setTimeout(hide_toast, params.timeout);
    }

    const logo =
      params.logo &&
      mapp.utils.html`<img class="toast-logo" slot="icon" src=${params.logo}>`;

    const container = mapp.utils.html.node`
      <sp-toast
        open
        data-id=${params.data_id}
        class="sp-toast"
        variant=${params.variant}
        onclose=${(e) => {
          // The toast must not be closed before the promise resolves.
          e.preventDefault();
          hide_toast();
        }}>
        ${logo}
        ${params.content}
        ${actions}`;

    mapp.ui.spectrum.themeRoot().append(container);

    function hide_toast(e, action) {
      if (!container.isConnected) return;

      container.classList.add('ease-out');

      // element removed in a timeout so that hide smooth animation can complete
      setTimeout(() => container.remove(), 600);

      if (typeof action?.callback === 'function') action.callback(e);

      resolve(e?.currentTarget?.getAttribute?.('value') ?? undefined);
    }
  });
}
