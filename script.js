const socket = io();

// Referencias del DOM
const usernameInput = document.getElementById('username-input');
const avatarBtn = document.getElementById('avatar-btn');
const avatarInput = document.getElementById('avatar-input');
const myAvatarPreview = document.getElementById('my-avatar-preview');
const myAvatarInitial = document.getElementById('my-avatar-initial');

const usersContainer = document.getElementById('users-container');
const chatContainer = document.getElementById('chat-container');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const chatTitle = document.getElementById('chat-title');

// Controles multimedia
const emojiBtn = document.getElementById('emoji-btn');
const emojiPicker = document.getElementById('emoji-picker');
const imageBtn = document.getElementById('image-btn');
const imageInput = document.getElementById('image-input');
const micBtn = document.getElementById('mic-btn');
const recordingStatus = document.getElementById('recording-status');

// Estado local
let currentRecipientId = 'global';
let currentRecipientName = 'Chat General';
let myUsername = `Usuario_${Math.floor(Math.random() * 900) + 100}`;
let myAvatar = null;

usernameInput.value = myUsername;
myAvatarInitial.textContent = myUsername.charAt(0).toUpperCase();

function syncProfile() {
    socket.emit('update_profile', {
        username: myUsername,
        avatar: myAvatar
    });
}

// REGISTRAR PERFIL AL CONECTAR
socket.on('connect', () => {
    syncProfile();
});

usernameInput.addEventListener('change', () => {
    myUsername = usernameInput.value.trim() || 'Anónimo';
    myAvatarInitial.textContent = myUsername.charAt(0).toUpperCase();
    syncProfile();
});

// SELECCIÓN Y COMPRESIÓN DE FOTO DE PERFIL
avatarBtn.addEventListener('click', () => avatarInput.click());

avatarInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
            // Redimensionar a 150x150px para mantener fluida la red local
            const canvas = document.createElement('canvas');
            const size = 150;
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');

            // Recorte cuadrado centrado
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;

            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            myAvatar = canvas.toDataURL('image/jpeg', 0.8);

            // Actualizar vista previa local
            myAvatarPreview.src = myAvatar;
            myAvatarPreview.style.display = 'block';
            myAvatarInitial.style.display = 'none';

            syncProfile();
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    avatarInput.value = '';
});

// Actualizar lista de contactos laterales
socket.on('update_users', (users) => {
    usersContainer.innerHTML = `
        <div class="user-item ${currentRecipientId === 'global' ? 'active' : ''}" data-id="global" data-name="Chat General">
            <div class="user-avatar">🌐</div>
            <div>
                <div style="font-weight: 500;">Chat General</div>
                <div style="font-size: 0.7rem; color: #94a3b8;">Visible para todos</div>
            </div>
        </div>
    `;

    users.forEach(user => {
        if (user.id !== socket.id) {
            const isActive = currentRecipientId === user.id ? 'active' : '';
            const initial = user.username.charAt(0).toUpperCase();
            const avatarContent = user.avatar 
                ? `<img src="${user.avatar}" alt="${escapeHtml(user.username)}" />` 
                : initial;

            const item = document.createElement('div');
            item.className = `user-item ${isActive}`;
            item.dataset.id = user.id;
            item.dataset.name = user.username;
            item.innerHTML = `
                <div class="user-avatar">${avatarContent}</div>
                <div>
                    <div style="font-weight: 500;">${escapeHtml(user.username)}</div>
                    <div style="font-size: 0.7rem; color: #34d399;">En línea</div>
                </div>
            `;
            usersContainer.appendChild(item);
        }
    });

    // Eventos de selección de chat
    document.querySelectorAll('.user-item').forEach(el => {
        el.addEventListener('click', () => {
            document.querySelectorAll('.user-item').forEach(i => i.classList.remove('active'));
            el.classList.add('active');
            currentRecipientId = el.dataset.id;
            currentRecipientName = el.dataset.name;
            chatTitle.textContent = currentRecipientId === 'global' ? 'Chat General' : `Privado con: ${currentRecipientName}`;
        });
    });
});

// Envío de mensajes de texto
chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (text) {
        sendData('text', text);
        messageInput.value = '';
        messageInput.focus();
    }
});

function sendData(type, content) {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const data = {
        senderId: socket.id,
        senderName: myUsername,
        senderAvatar: myAvatar,
        recipientId: currentRecipientId === 'global' ? null : currentRecipientId,
        type,
        content,
        time
    };
    socket.emit('chat_message', data);
}

// Recepción y renderizado de mensajes
socket.on('chat_message', (data) => {
    const isGlobalMessage = !data.recipientId;
    const isPrivateRelevant = data.recipientId === socket.id || data.senderId === socket.id;

    if (currentRecipientId === 'global' && !isGlobalMessage) return;
    if (currentRecipientId !== 'global' && isGlobalMessage) return;
    if (currentRecipientId !== 'global' && !isPrivateRelevant) return;

    const isMe = data.senderId === socket.id;
    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${isMe ? 'me' : 'other'}`;

    const initial = data.senderName.charAt(0).toUpperCase();
    const avatarBadge = data.senderAvatar 
        ? `<span class="message-avatar"><img src="${data.senderAvatar}" alt="Avatar" /></span>`
        : `<span class="message-avatar">${initial}</span>`;

    let contentHTML = '';
    if (data.type === 'text') {
        contentHTML = `<div class="message-bubble">${escapeHtml(data.content)}</div>`;
    } else if (data.type === 'image') {
        contentHTML = `<div class="message-bubble"><img src="${data.content}" alt="Imagen enviada" /></div>`;
    } else if (data.type === 'audio') {
        contentHTML = `<div class="message-bubble"><audio controls src="${data.content}"></audio></div>`;
    }

    wrapper.innerHTML = `
        <div class="message-info">
            ${!isMe ? avatarBadge : ''}
            <span class="message-user">${escapeHtml(data.senderName)}</span>
            <span class="message-time">${data.time}</span>
            ${isMe ? avatarBadge : ''}
        </div>
        ${contentHTML}
    `;

    chatContainer.appendChild(wrapper);
    chatContainer.scrollTop = chatContainer.scrollHeight;
});

// --- PANEL DE EMOJIS ---
emojiBtn.addEventListener('click', () => {
    emojiPicker.style.display = emojiPicker.style.display === 'grid' ? 'none' : 'grid';
});

emojiPicker.querySelectorAll('span').forEach(emoji => {
    emoji.addEventListener('click', () => {
        messageInput.value += emoji.textContent;
        emojiPicker.style.display = 'none';
        messageInput.focus();
    });
});

// --- ENVIAR IMÁGENES ---
imageBtn.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(event) {
            sendData('image', event.target.result);
        };
        reader.readAsDataURL(file);
        imageInput.value = '';
    }
});

// --- GRABACIÓN Y ENVÍO DE AUDIOS ---
let mediaRecorder;
let audioChunks = [];
let isRecording = false;

micBtn.addEventListener('click', async () => {
    if (!isRecording) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];

            mediaRecorder.ondataavailable = event => {
                audioChunks.push(event.data);
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                const reader = new FileReader();
                reader.onload = function(e) {
                    sendData('audio', e.target.result);
                };
                reader.readAsDataURL(audioBlob);
            };

            mediaRecorder.start();
            isRecording = true;
            micBtn.style.color = '#ef4444';
            recordingStatus.style.display = 'inline';
        } catch (err) {
            alert('No se pudo acceder al micrófono. Asegúrate de conceder los permisos correspondientes.');
        }
    } else {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        isRecording = false;
        micBtn.style.color = '#94a3b8';
        recordingStatus.style.display = 'none';
    }
});

function escapeHtml(text) {
    if (!text) return '';
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}