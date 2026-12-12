// Used only in pull-request builds. This module has no SDK or transport dependencies.
function noop() {}

exports.init = noop;
exports.replayIntegration = noop;
exports.captureException = noop;
exports.captureRouterTransitionStart = noop;
exports.captureRequestError = noop;
