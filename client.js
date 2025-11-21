const { io } = require("socket.io-client");

const socket = io("http://localhost:5000");

// Join a room
socket.emit("joinRoom", "project123");

// Send a message after connecting
socket.on("connect", () => {
  console.log("✅ Connected to server");

  socket.emit("chatMessage", {
    room: "project123",
    user: "Ikram",
    message: "Hello Team "
  });
});

// Listen for messages
socket.on("chatMessage", (data) => {
  console.log("📩 New Message:", data);
});
