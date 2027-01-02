// On its own for Daily cash breaks (spec sections 2 and 12): earned per workflow, offered once it meets the bar, and taken back in one click.

/** The bar On its own is offered at, in the words Home's ask and the workflow's Settings use. */
export const ON_ITS_OWN_BAR = '19 of its last 20 runs were accepted as they were, and no break was missed in 14 days';
/** Why it isn't offered yet, before it meets the bar. */
export const ON_ITS_OWN_NOT_YET = 'Tend offers this once 95% of its last 20 runs are accepted as they were, with no break missed in 14 days.';

/** Daily cash breaks meets the bar once Sarah has reviewed a few more matches: from Wednesday in the demo. */
export const onItsOwnOffered = (day: number) => day >= 2;
