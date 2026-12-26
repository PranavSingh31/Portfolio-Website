
(() => {
    // ==========================================
    // CONFIGURATION
    // ==========================================

    const API_URL = "https://pranav-ai-backend.onrender.com/api/chat";

    // ==========================================
    // HTML ELEMENTS
    // ==========================================

    const menuButton = document.getElementById("chatbot-toggle");
    const panel = document.getElementById("chatbot-container");
    const closeButton = document.getElementById("chatbot-close");
    const input = document.getElementById("chatbot-input");
    const sendButton = document.getElementById("chatbot-send");
    const messagesElement = document.getElementById("chatbot-messages");

    if (
        !menuButton ||
        !panel ||
        !closeButton ||
        !input ||
        !sendButton ||
        !messagesElement
    ) {
        console.error("Pranav AI: Required HTML elements not found.");
        return;
    }

    let history = [];
    let isSending = false;

    // ==========================================
    // OPEN / CLOSE CHATBOT
    // ==========================================

    function setOpen(open) {
        panel.classList.toggle("chatbot-hidden", !open);

        const icon = menuButton.querySelector("i");

        if (icon) {
            icon.className = open ? "bx bx-x" : "bx bx-menu";
        }

        menuButton.setAttribute("aria-expanded", String(open));

        if (open) {
            input.focus();
        }
    }

    menuButton.addEventListener("click", () => {
        setOpen(panel.classList.contains("chatbot-hidden"));
    });

    closeButton.addEventListener("click", () => {
        setOpen(false);
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            setOpen(false);
        }
    });

    // ==========================================
    // DISPLAY MESSAGES
    // ==========================================

    function addMessage(message, sender, error = false) {
        const bubble = document.createElement("div");

        bubble.className =
            sender === "user" ? "user-message" : "bot-message";

        if (error) {
            bubble.style.background = "#8b3030";
        }

        bubble.textContent = message;

        messagesElement.appendChild(bubble);
        messagesElement.scrollTop = messagesElement.scrollHeight;

        return bubble;
    }

    // ==========================================
    // SEND MESSAGE TO GROQ BACKEND
    // ==========================================

    async function sendMessage() {
        const message = input.value.trim();

        if (!message || isSending) return;

        history.push({
            role: "user",
            content: message
        });

        addMessage(message, "user");

        input.value = "";

        isSending = true;
        sendButton.disabled = true;
        input.disabled = true;

        let answerBubble = null;

        try {
            const response = await fetch(API_URL, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "Accept": "text/event-stream"
                },

                body: JSON.stringify({
                    messages: history
                })
            });

            if (!response.ok) {
                const errorText = await response.text();

                throw new Error(
                    `Backend error (${response.status}): ${errorText.slice(0, 250)}`
                );
            }

            if (!response.body) {
                throw new Error("No response received from the backend.");
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            let buffer = "";
            let answer = "";

            answerBubble = addMessage("Thinking...", "bot");

            while (true) {
                const { value, done } = await reader.read();

                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                const events = buffer.split("\n\n");
                buffer = events.pop() || "";

                for (const eventText of events) {
                    const dataLine = eventText
                        .split("\n")
                        .find(line => line.startsWith("data: "));

                    if (!dataLine) continue;

                    const payloadText = dataLine.slice(6);

                    if (payloadText === "[DONE]") continue;

                    const payload = JSON.parse(payloadText);

                    if (payload.error) {
                        throw new Error(payload.error);
                    }

                    if (payload.token) {
                        answer += payload.token;

                        answerBubble.textContent = answer;

                        messagesElement.scrollTop =
                            messagesElement.scrollHeight;
                    }
                }
            }

            if (!answer) {
                throw new Error("The AI returned an empty response.");
            }

            history.push({
                role: "assistant",
                content: answer
            });

        } catch (error) {
            console.error("Pranav AI Error:", error);

            if (answerBubble) {
                answerBubble.remove();
            }

            addMessage(
                error.message || "Something went wrong. Please try again.",
                "bot",
                true
            );

            // Remove failed user message from conversation history.
            history.pop();

        } finally {
            isSending = false;
            sendButton.disabled = false;
            input.disabled = false;
            input.focus();
        }
    }

    // ==========================================
    // SEND BUTTON
    // ==========================================

    sendButton.addEventListener("click", sendMessage);

    // ==========================================
    // ENTER TO SEND
    // ==========================================

    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            sendMessage();
        }
    });

    console.log("Pranav AI chatbot initialized successfully.");

})();
