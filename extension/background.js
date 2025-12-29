

let recording = false;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
        try {
            if (message.action === "START_RECORDING") {
                await startRecording(message.streamId);
                sendResponse({ status: "started" });
            } else if (message.action === "STOP_RECORDING") {
                await stopRecording();
                sendResponse({ status: "stopped" });
            }
        } catch (error) {
            console.error("Background error:", error);
            sendResponse({ status: "error", error: error.message });
        }
    })();
    return true;
});

async function startRecording(streamId) {
    if (recording) return;

   
    const existingContexts = await chrome.runtime.getContexts({});
    const offscreenDocument = existingContexts.find(c => c.contextType === 'OFFSCREEN_DOCUMENT');

    if (!offscreenDocument) {
        await chrome.offscreen.createDocument({
            url: 'offscreen.html',
            reasons: ['USER_MEDIA'],
            justification: 'Recording meeting audio from the active tab.'
        });
    }

    recording = true;

    // Send message to offscreen document to start
    chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'START',
        data: streamId
    });
}

async function stopRecording() {
    if (!recording) return;

    chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'STOP'
    });

    recording = false;

    // Close offscreen document to save resources? 
    // Usually better to keep it open if re-recording is frequent, but for MVP we can close or leave it.
    // For now, we leave it open.
}
