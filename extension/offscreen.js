

let mediaRecorder;
let audioChunks = [];

chrome.runtime.onMessage.addListener(async (message) => {
    if (message.target !== 'offscreen') return;

    if (message.type === 'START') {
        startRecording(message.data);
    } else if (message.type === 'STOP') {
        stopRecording();
    }
});

async function startRecording(streamId) {
    try {
        const media = await navigator.mediaDevices.getUserMedia({
            audio: {
                mandatory: {
                    chromeMediaSource: 'tab',
                    chromeMediaSourceId: streamId
                }
            },
            video: {
                mandatory: {
                    chromeMediaSource: 'tab',
                    chromeMediaSourceId: streamId
                }
            }
        });

        // We only need audio, so stop the video track to save resources
        const videoTrack = media.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.stop();
        }

        // Use Web Audio API to mix microphone if needed? 
        // For meeting tabs, system audio (tab audio) is usually enough as it captures everyone.
        // But if the user wants to record THEIR own mic, we need to mix streams.
        // MVP: Only record tab audio (other speakers). User's mic might not be captured if they are muted in the meeting app or if tab capture doesn't grab mic input from the page.
        // Note: Tab capture captures what comes OUT of the speakers.

        // Create MediaRecorder
        mediaRecorder = new MediaRecorder(media, { mimeType: 'audio/webm' });

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(audioChunks, { type: 'audio/webm' });
            audioChunks = []; // Reset

            // Convert blob to file and upload
            uploadAudio(blob);

            // Stop all tracks
            media.getTracks().forEach(t => t.stop());
        };

        mediaRecorder.start();
        console.log("Recording started...");
    } catch (err) {
        console.error("Error starting recording:", err.name, err.message, err);
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
        console.log("Recording stopped...");
    }
}

async function uploadAudio(blob) {
    console.log("Uploading audio...", blob.size);

    const formData = new FormData();
    formData.append("file", blob, "meeting_recording.webm");

    try {
        // Send to backend
        const response = await fetch("http://127.0.0.1:8000/analyze", {
            method: "POST",
            body: formData
        });

        const data = await response.json();
        console.log("Analysis complete:", data);

        // Notify Popup/Background with results
        // Since popup might be closed, we should store in storage or send to background
        chrome.runtime.sendMessage({
            action: "ANALYSIS_COMPLETE",
            data: data
        });

    } catch (err) {
        console.error("Upload failed:", err);
        chrome.runtime.sendMessage({
            action: "ANALYSIS_ERROR",
            error: err.toString()
        });
    }
}
