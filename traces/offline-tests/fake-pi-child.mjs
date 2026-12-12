// FAKE child Pi for offline tests: prints one assistant message_end event, no API call.
const i = process.argv.indexOf("--model"); const model = process.argv[i + 1];
console.log(JSON.stringify({ type: "message_end", message: { role: "assistant", model, content: [{ type: "text", text: "fake sub-agent answer from " + model }], usage: { input: 1200, cacheRead: 0, cacheWrite: 0, output: 150 } } }));
