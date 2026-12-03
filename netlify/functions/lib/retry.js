const DELAYS = [500, 1000, 2000, 3000];

async function withRetry(fn, maxAttempts) {
  var attempts = maxAttempts || 5;
  for (var i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      var code = err.code || (err.response && err.response.status) || 0;
      var retryable = code === 429 || (code >= 500 && code < 600);
      if (!retryable || i >= attempts - 1) throw err;
      await new Promise(function (r) { setTimeout(r, DELAYS[i] || 3000); });
    }
  }
}

module.exports = { withRetry };
