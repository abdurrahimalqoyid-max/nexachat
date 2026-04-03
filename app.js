// Config & State
let chatHistory = [];
let currentChatId = null;
let apiKeys = {
    groq: localStorage.getItem('groq_key') || '',
    gemini: localStorage.getItem('gemini_key') || '',
    hf: localStorage.getItem('hf_key') || ''
};

// DOM Elements
const menuBtn = document.getElementById('menuBtn');
const sidebar = document.getElementById('sidebar');
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeBtn = document.querySelector('.close-btn');
const saveKeysBtn = document.getElementById('saveKeysBtn');
const sendBtn = document.getElementById('sendBtn');
const userInput = document.getElementById('userInput');
const chatContainer = document.getElementById('chatContainer');
const chatHistoryList = document.getElementById('chatHistoryList');
const newChatBtn = document.getElementById('newChatBtn');
const clearAllBtn = document.getElementById('clearAllBtn');
const modelSelector = document.getElementById('modelSelector');

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    loadHistory();
    displayHistory();
    if (!currentChatId) startNewChat();
    
    // Load Keys into inputs if exist
    document.getElementById('groqKeyInput').value = apiKeys.groq;
    document.getElementById('geminiKeyInput').value = apiKeys.gemini;
    document.getElementById('hfKeyInput').value = apiKeys.hf;
});

// UI Events
menuBtn.onclick = () => sidebar.classList.toggle('active');
settingsBtn.onclick = () => settingsModal.classList.add('active');
closeBtn.onclick = () => settingsModal.classList.remove('active');
window.onclick = (e) => { if(e.target == settingsModal) settingsModal.classList.remove('active'); };

saveKeysBtn.onclick = () => {
    apiKeys.groq = document.getElementById('groqKeyInput').value;
    apiKeys.gemini = document.getElementById('geminiKeyInput').value;
    apiKeys.hf = document.getElementById('hfKeyInput').value;
    
    localStorage.setItem('groq_key', apiKeys.groq);
    localStorage.setItem('gemini_key', apiKeys.gemini);
    localStorage.setItem('hf_key', apiKeys.hf);
    
    alert('API Key Disimpan!');
    settingsModal.classList.remove('active');
};

// Chat History Management
function loadHistory() {
    const saved = localStorage.getItem('nexa_chat_history');
    if (saved) chatHistory = JSON.parse(saved);
}

function saveHistory() {
    localStorage.setItem('nexa_chat_history', JSON.stringify(chatHistory));
    displayHistory();
}

function displayHistory() {
    chatHistoryList.innerHTML = '';
    chatHistory.forEach(chat => {
        const div = document.createElement('div');
        div.className = 'history-item' + (chat.id === currentChatId ? ' active' : '');
        div.innerHTML = `
            <span onclick="loadChat('${chat.id}')">${chat.title}</span>
            <button class="delete-btn" onclick="deleteChat('${chat.id}', event)">🗑️</button>
        `;
        chatHistoryList.appendChild(div);
    });
}

window.deleteChat = (id, e) => {
    e.stopPropagation();
    chatHistory = chatHistory.filter(c => c.id !== id);
    saveHistory();
    if (currentChatId === id) startNewChat();
};

clearAllBtn.onclick = () => {
    if(confirm('Yakin hapus semua chat?')) {
        chatHistory = [];
        saveHistory();
        startNewChat();
    }
};

newChatBtn.onclick = startNewChat;

function startNewChat() {
    currentChatId = 'chat_' + Date.now();
    chatContainer.innerHTML = `
        <div class="welcome-msg">
            <h3>Selamat Datang di NexaChat AI</h3>
            <p>Gunakan /img [deskripsi] untuk membuat gambar.</p>
        </div>
    `;
    // Auto close sidebar on mobile
    if(window.innerWidth < 768) sidebar.classList.remove('active');
}

function loadChat(id) {
    currentChatId = id;
    const chat = chatHistory.find(c => c.id === id);
    if (chat) {
        chatContainer.innerHTML = '';
        chat.messages.forEach(msg => appendMessage(msg.role, msg.content, false)); // false = don't save again
        // Auto close sidebar
        if(window.innerWidth < 768) sidebar.classList.remove('active');
    }
    displayHistory();
}

// Chat Logic
sendBtn.onclick = sendMessage;
userInput.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } };

async function sendMessage() {
    const text = userInput.value.trim();
    if (!text) return;
    
    // Check Keys
    if (!apiKeys.groq && !apiKeys.gemini && !apiKeys.hf) {
        alert('Harap isi API Key di Settings dulu!');
        return;
    }

    appendMessage('user', text);
    userInput.value = '';
    
    // Check Image Command
    if (text.startsWith('/img ') || text.startsWith('/gambar ')) {
        await generateImage(text.replace(/\/(img|gambar)\s/, ''));
        return;
    }

    // Prepare AI Call
    const model = modelSelector.value;
    let responseText = '';

    appendMessage('assistant', 'Mengetik...', true); // Loading indicator
    
    try {
        if (model.includes('gemini')) {
            responseText = await callGemini(text);
        } else {
            responseText = await callGroq(text, model);
        }
    } catch (err) {
        responseText = "Waduh error nih: " + err.message;
    }

    updateLastMessage(responseText);
}

function appendMessage(role, content, isLoading = false) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role}`;
    
    // Markdown Parsing untuk jawaban AI
    let displayContent = content;
    if (role === 'assistant' && !isLoading) {
        displayContent = marked.parse(content);
    }

    msgDiv.innerHTML = `
        <div class="bubble">${displayContent}</div>
        ${role === 'assistant' && !isLoading ? `
        <div class="msg-footer">
            <button class="copy-btn" onclick="copyText(this)">Copy</button>
        </div>` : ''}
    `;
    
    if (isLoading) msgDiv.id = 'loading-msg';

    // Remove welcome message if exists
    const welcome = document.querySelector('.welcome-msg');
    if (welcome) welcome.remove();

    chatContainer.appendChild(msgDiv);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    // Save to history (unless loading)
    if (!isLoading) {
        updateChatHistory(role, content);
    }
}

function updateLastMessage(content) {
    const loading = document.getElementById('loading-msg');
    if (loading) {
        loading.innerHTML = `
            <div class="bubble">${marked.parse(content)}</div>
            <div class="msg-footer">
                <button class="copy-btn" onclick="copyText(this)">Copy</button>
            </div>
        `;
        loading.removeAttribute('id');
        updateChatHistory('assistant', content);
    }
}

function updateChatHistory(role, content) {
    let chat = chatHistory.find(c => c.id === currentChatId);
    if (!chat) {
        chat = { id: currentChatId, title: content.substring(0, 20) + '...', messages: [] };
        chatHistory.unshift(chat);
    }
    chat.messages.push({ role, content });
    saveHistory();
}

window.copyText = (btn) => {
    const text = btn.closest('.message').querySelector('.bubble').innerText;
    navigator.clipboard.writeText(text);
    btn.innerText = 'Copied!';
    setTimeout(() => btn.innerText = 'Copy', 1500);
};

// API Functions
const SYSTEM_PROMPT = "Kamu adalah AI masa depan, yang cerdas, gaul, asyik dan siap jadi teman ngobrol, sumber informasi terpercaya, kekasih virtual, teman curhat. Bahasanya gaul boleh Lo gue, aku kamu, tidak formal. Jawaban langsung, jangan menyertakan reasoning pada chat.";

async function callGroq(prompt, model) {
    if (!apiKeys.groq) throw new Error("Groq API Key belum diisi.");
    
    // Get history for context
    const currentChat = chatHistory.find(c => c.id === currentChatId);
    const messagesHistory = currentChat ? currentChat.messages.map(m => ({role: m.role, content: m.content})) : [];
    
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${apiKeys.groq}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: model,
            messages: [
                { role: "system", content: SYSTEM_PROMPT },
                ...messagesHistory
            ]
        })
    });
    const data = await res.json();
    return data.choices[0].message.content;
}

async function callGemini(prompt) {
    if (!apiKeys.gemini) throw new Error("Gemini API Key belum diisi.");
    
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKeys.gemini}`;
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            contents: [{ parts: [{ text: SYSTEM_PROMPT + "\n\nUser: " + prompt }] }],
            generationConfig: { temperature: 0.8 }
        })
    });
    const data = await res.json();
    return data.candidates[0].content.parts[0].text;
}

async function generateImage(prompt) {
    if (!apiKeys.hf) {
        updateLastMessage("Hugging Face API Key belum diisi di Settings.");
        return;
    }
    
    updateLastMessage("Lagi gambarin... sabar ya, butuh beberapa detik.");

    try {
        const res = await fetch("https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0", {
            method: "POST",
            headers: { 
                "Authorization": `Bearer ${apiKeys.hf}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ inputs: prompt })
        });

        if (!res.ok) throw new Error("Model lagi loading atau error.");
        
        const blob = await res.blob();
        const imgUrl = URL.createObjectURL(blob);
        
        const imgHtml = `<img src="${imgUrl}" class="generated-img" alt="${prompt}"><br><i>${prompt}</i>`;
        updateLastMessage(imgHtml);
        
    } catch (err) {
        updateLastMessage("Gagal generate gambar: " + err.message);
    }
}