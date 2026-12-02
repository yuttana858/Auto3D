export function BindEnter (inputs, action)
{
    for (const input of inputs) {
        input.addEventListener ('keydown', event => {
            if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat || event.defaultPrevented || input.disabled) { return; }
            event.preventDefault ();
            action (input);
        });
    }
}
