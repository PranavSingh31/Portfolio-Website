(() => {
    const API_URL = "https://pranav-ai-backend.onrender.com"; // Same-origin when Flask serves the portfolio.
    const menuButton = document.getElementById("aiMenuButton");
    const panel = document.getElementById("pranavAiPanel");
    const closeButton = document.getElementById("aiCloseButton");
    const clearButton = document.getElementById("aiClearButton");
    const form = document.getElementById("aiChatForm");
    const input = document.getElementById("aiChatInput");
    const sendButton = document.getElementById("aiSendButton");
    const messagesElement = document.getElementById("aiChatMessages");

    if (!menuButton || !panel || !form) return;

    let history = [];
    let isSending = false;

    function setOpen(open) {
        panel.classList.toggle("is-open", open);
        menuButton.classList.toggle("is-open", open);
        menuButton.setAttribute("aria-expanded", String(open));
        panel.setAttribute("aria-hidden", String(!open));
        if (open) input.focus();
    }

    function addMessage(text, type, extraClass = "") {
        const bubble = document.createElement("div");
        bubble.className = `ai-message ai-message-${type} ${extraClass}`.trim();
        bubble.textContent = text; // textContent prevents HTML injection.
        messagesElement.appendChild(bubble);
        messagesElement.scrollTop = messagesElement.scrollHeight;
        return bubble;
    }

    function resetConversation() {
        history = [];
        messagesElement.replaceChildren();
        addMessage("Conversation cleared. What would you like to know about Pranav?", "bot");
        input.focus();
    }

    menuButton.addEventListener("click", () => {
        setOpen(!panel.classList.contains("is-open"));
    });
    closeButton.addEventListener("click", () => setOpen(false));
    clearButton.addEventListener("click", resetConversation);

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && panel.classList.contains("is-open")) {
            setOpen(false);
        }
    });

    input.addEventListener("input", () => {
        input.style.height = "auto";
        input.style.height = `${Math.min(input.scrollHeight, 100)}px`;
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            form.requestSubmit();
        }
    });

    async function streamReply() {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: history })
        });

        if (!response.ok || !response.body) {
            let message = "Couldn't reach Pranav AI. Please try again.";
            try {
                const data = await response.json();
                if (data.error) message = data.error;
            } catch (_) {}
            throw new Error(message);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let answer = "";
        const bubble = addMessage("", "bot");

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split("\n\n");
            buffer = events.pop() || "";

            for (const eventText of events) {
                const dataLine = eventText.split("\n").find(line => line.startsWith("data: "));
                if (!dataLine) continue;

                const payloadText = dataLine.slice(6);
                if (payloadText === "[DONE]") continue;

                const payload = JSON.parse(payloadText);
                if (payload.error) throw new Error(payload.error);

                if (payload.token) {
                    answer += payload.token;
                    bubble.textContent = answer;
                    messagesElement.scrollTop = messagesElement.scrollHeight;
                }
            }
        }

        if (!answer) {
            bubble.textContent = "I couldn't generate a response. Please try again.";
        }
        return answer;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const message = input.value.trim();
        if (!message || isSending) return;

        history.push({ role: "user", content: message });
        addMessage(message, "user");
        input.value = "";
        input.style.height = "auto";
        isSending = true;
        sendButton.disabled = true;
        input.disabled = true;

        try {
            const answer = await streamReply();
            if (answer) history.push({ role: "assistant", content: answer });
        } catch (error) {
            addMessage(error.message || "Something went wrong. Please try again.", "bot", "ai-message-error");
            // Remove the unanswered user message so retrying doesn't duplicate it.
            history.pop();
        } finally {
            isSending = false;
            sendButton.disabled = false;
            input.disabled = false;
            input.focus();
        }
    });
})();
