// server.js - للسيرفر الخارجي
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// بيانات التطبيق
const rooms = {};
const questions = [
    {
        "question": "ما هو أسرع حيوان في العالم؟",
        "options": ["الفهد", "الأسد", "النمر", "الغزال"],
        "answer": "الفهد"
    },
    {
        "question": "ما هي عاصمة اليابان؟",
        "options": ["أوساكا", "كيوتو", "طوكيو", "هيروشيما"],
        "answer": "طوكيو"
    },
    {
        "question": "كم عدد الكواكب في النظام الشمسي؟",
        "options": ["7", "8", "9", "10"],
        "answer": "8"
    },
    {
        "question": "ما هو أطول نهر في العالم؟",
        "options": ["نهر النيل", "نهر الأمازون", "نهر المسيسيبي", "نهر اليانغتسي"],
        "answer": "نهر النيل"
    },
    {
        "question": "ما هو العنصر الكيميائي الذي رمزه 'O'؟",
        "options": ["ذهب", "فضة", "أوكسجين", "أوزميوم"],
        "answer": "أوكسجين"
    },
    {
        "question": "في أي عام هبط الإنسان على سطح القمر لأول مرة؟",
        "options": ["1965", "1969", "1972", "1975"],
        "answer": "1969"
    },
    {
        "question": "ما هو أصغر كوكب في النظام الشمسي؟",
        "options": ["المريخ", "الزهرة", "عطارد", "بلوتو"],
        "answer": "عطارد"
    },
    {
        "question": "ما هو الغاز الأكثر وفرة في الغلاف الجوي للأرض؟",
        "options": ["الأكسجين", "ثاني أكسيد الكربون", "النيتروجين", "الهيدروجين"],
        "answer": "النيتروجين"
    },
    {
        "question": "ما هي اللغة الأكثر تحدثاً في العالم؟",
        "options": ["الإنجليزية", "الإسبانية", "المندرين", "الهندية"],
        "answer": "المندرين"
    },
    {
        "question": "ما هو أعمق محيط في العالم؟",
        "options": ["المحيط الأطلسي", "المحيط الهندي", "المحيط الهادئ", "المحيط المتجمد الشمالي"],
        "answer": "المحيط الهادئ"
    }
];

// وظيفة إنشاء رقم روم عشوائي
function generateRoomCode() {
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += Math.floor(Math.random() * 10);
    }
    return code;
}

// نقطة النهاية للتحقق من حالة السيرفر
app.get('/status', (req, res) => {
    res.json({ 
        status: 'يعمل', 
        rooms: Object.keys(rooms).length,
        players: Object.values(rooms).reduce((acc, room) => acc + Object.keys(room.players).length, 0),
        version: '1.0.0'
    });
});

// التعامل مع اتصالات Socket.io
io.on('connection', (socket) => {
    console.log('مستخدم متصل:', socket.id);

    // إنشاء روم جديد
    socket.on('createRoom', (data) => {
        const roomCode = generateRoomCode();
        rooms[roomCode] = {
            players: {
                [socket.id]: {
                    name: data.playerName,
                    score: 0,
                    answered: false
                }
            },
            host: socket.id,
            gameState: 'waiting',
            currentQuestion: 0,
            questions: [...questions].sort(() => Math.random() - 0.5).slice(0, 10)
        };

        socket.join(roomCode);
        socket.emit('roomCreated', { 
            roomCode, 
            players: rooms[roomCode].players 
        });
        
        console.log(`تم إنشاء الروم ${roomCode} بواسطة ${data.playerName}`);
    });

    // الانضمام إلى روم موجود
    socket.on('joinRoom', (data) => {
        const { roomCode, playerName } = data;

        if (!rooms[roomCode]) {
            socket.emit('error', { message: 'الروم غير موجود!' });
            return;
        }

        if (rooms[roomCode].gameState !== 'waiting') {
            socket.emit('error', { message: 'اللعبة بدأت بالفعل!' });
            return;
        }

        if (Object.keys(rooms[roomCode].players).length >= 8) {
            socket.emit('error', { message: 'الروم ممتلئ!' });
            return;
        }

        rooms[roomCode].players[socket.id] = {
            name: playerName,
            score: 0,
            answered: false
        };

        socket.join(roomCode);
        socket.emit('roomJoined', { 
            roomCode, 
            players: rooms[roomCode].players 
        });
        
        socket.to(roomCode).emit('playerJoined', { 
            playerName, 
            players: rooms[roomCode].players 
        });
        
        console.log(`انضم ${playerName} إلى الروم ${roomCode}`);
    });

    // بدء اللعبة
    socket.on('startGame', (data) => {
        const { roomCode } = data;
        const room = rooms[roomCode];

        if (room && room.gameState === 'waiting' && room.host === socket.id) {
            room.gameState = 'playing';
            room.currentQuestion = 0;
            
            Object.keys(room.players).forEach(playerId => {
                room.players[playerId].score = 0;
                room.players[playerId].answered = false;
            });

            io.to(roomCode).emit('gameStarted', { 
                questions: room.questions,
                players: room.players
            });
            
            console.log(`بدأت اللعبة في الروم ${roomCode}`);
        }
    });

    // استقبال الإجابات
    socket.on('answer', (data) => {
        const { roomCode, answer } = data;
        const room = rooms[roomCode];

        if (!room || room.gameState !== 'playing') return;

        const player = room.players[socket.id];
        if (!player || player.answered) return;

        player.answered = true;
        const currentQuestion = room.questions[room.currentQuestion];
        const isCorrect = answer === currentQuestion.answer;

        if (isCorrect) {
            player.score += 10;
        }

        socket.emit('showAnswerResult', {
            isCorrect,
            correctAnswer: currentQuestion.answer,
            playerAnswer: answer
        });

        io.to(roomCode).emit('updateScores', { players: room.players });

        const allAnswered = Object.values(room.players).every(p => p.answered);
        if (allAnswered) {
            setTimeout(() => {
                room.currentQuestion++;
                
                if (room.currentQuestion < room.questions.length) {
                    Object.keys(room.players).forEach(playerId => {
                        room.players[playerId].answered = false;
                    });
                    
                    io.to(roomCode).emit('nextQuestion', { 
                        questionIndex: room.currentQuestion,
                        scores: Object.fromEntries(
                            Object.entries(room.players).map(([id, player]) => [id, player.score])
                        )
                    });
                } else {
                    room.gameState = 'finished';
                    const results = Object.entries(room.players).map(([id, player]) => ({
                        id,
                        name: player.name,
                        score: player.score
                    }));
                    
                    io.to(roomCode).emit('gameFinished', { results });
                    console.log(`انتهت اللعبة في الروم ${roomCode}`);
                }
            }, 3000);
        }
    });

    // بدء جولة جديدة
    socket.on('newGame', (data) => {
        const { roomCode } = data;
        const room = rooms[roomCode];

        if (room && room.host === socket.id) {
            room.gameState = 'waiting';
            room.currentQuestion = 0;
            room.questions = [...questions].sort(() => Math.random() - 0.5).slice(0, 10);
            
            Object.keys(room.players).forEach(playerId => {
                room.players[playerId].score = 0;
                room.players[playerId].answered = false;
            });

            io.to(roomCode).emit('roomCreated', { 
                roomCode, 
                players: room.players 
            });
            
            console.log(`بدأت جولة جديدة في الروم ${roomCode}`);
        }
    });

    // التعامل مع انقطاع الاتصال
    socket.on('disconnect', () => {
        console.log('مستخدم انقطع:', socket.id);
        
        for (const roomCode in rooms) {
            if (rooms[roomCode].players[socket.id]) {
                const playerName = rooms[roomCode].players[socket.id].name;
                delete rooms[roomCode].players[socket.id];
                
                if (rooms[roomCode].host === socket.id && Object.keys(rooms[roomCode].players).length > 0) {
                    rooms[roomCode].host = Object.keys(rooms[roomCode].players)[0];
                }
                
                if (Object.keys(rooms[roomCode].players).length === 0) {
                    delete rooms[roomCode];
                    console.log(`تم حذف الروم ${roomCode} لعدم وجود لاعبين`);
                } else {
                    io.to(roomCode).emit('playerLeft', { 
                        playerName, 
                        players: rooms[roomCode].players 
                    });
                    console.log(`غادر ${playerName} الروم ${roomCode}`);
                }
            }
        }
    });
});

// تشغيل السيرفر
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`✅ السيرفر يعمل على المنفذ ${PORT}`);
    console.log(`🌐 يمكنك الوصول للتطبيق على: http://localhost:${PORT}`);
});