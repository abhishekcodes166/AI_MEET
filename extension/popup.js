document.addEventListener('DOMContentLoaded', () => {
    const startBtn = document.getElementById('startBtn');
    const stopBtn = document.getElementById('stopBtn');
    const statusDiv = document.getElementById('status');
    const resultsDiv = document.getElementById('results');
    const summaryContent = document.getElementById('summaryContent');
    const actionItems = document.getElementById('actionItems');
    const downloadBtn = document.getElementById('downloadBtn');

    chrome.storage.local.get(['recording', 'lastSummary'], (result) => {
        if (result.recording) {
            setRecordingState(true);
        }
        if (result.lastSummary) {
            displayResults(result.lastSummary);
        }
    });

   
    chrome.runtime.onMessage.addListener((message) => {
        if (message.action === "ANALYSIS_COMPLETE") {
            setRecordingState(false);
            statusDiv.textContent = "Analysis Complete!";
            displayResults(message.data);

            
            chrome.storage.local.set({ lastSummary: message.data });
        } else if (message.action === "ANALYSIS_ERROR") {
            setRecordingState(false);
            statusDiv.textContent = "Error: " + message.error;
        }
    });

    startBtn.addEventListener('click', async () => {
        const tab = await getCurrentTab();
        if (!tab) {
            statusDiv.textContent = "Error: No active tab found.";
            return;
        }

      
        chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (streamId) => {
            if (chrome.runtime.lastError) {
                statusDiv.textContent = "Error: " + chrome.runtime.lastError.message;
                return;
            }

            chrome.runtime.sendMessage({
                action: "START_RECORDING",
                streamId: streamId
            }, (response) => {
                if (response && response.status === "started") {
                    setRecordingState(true);
                    chrome.storage.local.set({ recording: true });
                }
            });
        });
    });

    stopBtn.addEventListener('click', () => {
        statusDiv.textContent = "Stopping & Processing... (This may take a while)";
        chrome.runtime.sendMessage({ action: "STOP_RECORDING" }, (response) => {
            setRecordingState(false);
            stopBtn.disabled = true;
            statusDiv.textContent = "Uploading & Analyzing...";
            chrome.storage.local.set({ recording: false });
        });
    });

    downloadBtn.addEventListener('click', () => {
        const text = `Meeting Summary\n\n${summaryContent.textContent}\n\nAction Items:\n${actionItems.textContent}`;
        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'meeting_summary.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    });

    function setRecordingState(isRecording) {
        if (isRecording) {
            startBtn.disabled = true;
            stopBtn.disabled = false;
            statusDiv.textContent = "Recording in progress...";
            statusDiv.style.background = "#d1ecf1";
            statusDiv.style.color = "#0c5460";
        } else {
            startBtn.disabled = false;
            stopBtn.disabled = true;
            statusDiv.textContent = "Ready";
            statusDiv.style.background = "#e9ecef";
            statusDiv.style.color = "#333";
        }
    }

    function displayResults(data) {
        resultsDiv.classList.remove('hidden');

  
        summaryContent.textContent = data.summary?.overall_summary || "No summary available.";

       
        actionItems.innerHTML = '';
        const actions = data.summary?.action_items || [];
        actions.forEach(item => {
            const li = document.createElement('li');
            li.textContent = item;
            actionItems.appendChild(li);
        });
    }

    async function getCurrentTab() {
        let queryOptions = { active: true, lastFocusedWindow: true };
        let [tab] = await chrome.tabs.query(queryOptions);
        return tab;
    }
});
