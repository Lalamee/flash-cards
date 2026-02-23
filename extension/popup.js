document.addEventListener('DOMContentLoaded', () => {
    const startScreen = document.getElementById('startScreen');
    const studyScreen = document.getElementById('studyScreen');
    const resultsScreen = document.getElementById('resultsScreen');
    
    const generateBtn = document.getElementById('generateBtn');
    const statusMsg = document.getElementById('status');
    const errorBox = document.getElementById('errorBox');
    const cardAmountSelect = document.getElementById('cardAmount'); // Селект объема
    
    const progressContainer = document.getElementById('progressContainer');
    const progressText = document.getElementById('progressText');
    const progressFill = document.getElementById('progressFill');
    const deckContainer = document.getElementById('deckContainer');
    
    const activeCard = document.getElementById('activeCard');
    const questionText = document.getElementById('questionText');
    const answerText = document.getElementById('answerText');
    const actionButtons = document.getElementById('actionButtons');
    
    const btnWrong = document.getElementById('btnWrong');
    const btnCorrect = document.getElementById('btnCorrect');
    const scoreCircle = document.getElementById('scoreCircle');
    const scoreText = document.getElementById('scoreText');
    const restartBtn = document.getElementById('restartBtn');

    let flashcards = [];
    let currentIndex = 0;
    let score = 0;

    // --- ПРОВЕРКА СОХРАНЕНИЯ ПРИ ЗАПУСКЕ ---
    chrome.storage.local.get(['savedCards', 'savedIndex', 'savedScore'], (result) => {
        if (result.savedCards && result.savedCards.length > 0) {
            flashcards = result.savedCards;
            currentIndex = result.savedIndex || 0;
            score = result.savedScore || 0;
            
            // Если карточки не закончились, продолжаем обучение
            if (currentIndex < flashcards.length) {
                startStudySession(true); // true означает восстановление
            }
        }
    });

    // --- ФУНКЦИЯ СОХРАНЕНИЯ ПРОГРЕССА ---
    function saveProgress() {
        chrome.storage.local.set({
            savedCards: flashcards,
            savedIndex: currentIndex,
            savedScore: score
        });
    }

    generateBtn.addEventListener('click', async () => {
        errorBox.style.display = 'none';
        generateBtn.disabled = true;
        generateBtn.innerText = "Чтение сайта (может занять 10-30 сек)...";

        const selectedAmount = cardAmountSelect.value; // Читаем объем

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab || tab.url.startsWith('chrome://')) {
                throw new Error("Нельзя использовать расширение на этой странице.");
            }

            const scriptResult = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: () => document.body.innerText.substring(0, 50000)
            });

            const pageText = scriptResult[0].result;
            if (!pageText || pageText.trim().length < 50) {
                throw new Error("На странице нет текста для анализа.");
            }

            statusMsg.textContent = "Анализ текста нейросетью. Пожалуйста, подождите...";

            let response;
            try {
                response = await fetch('http://127.0.0.1:5000/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: pageText, amount: selectedAmount }) // Передаем объем
                });
            } catch (err) {
                throw new Error("Сервер не отвечает. Запустите server.py.");
            }

            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            flashcards = data.cards;
            startStudySession();

        } catch (error) {
            errorBox.innerHTML = `<b>Ошибка:</b><br>${error.message}`;
            errorBox.style.display = 'block';
            statusMsg.textContent = "Прервано";
            generateBtn.disabled = false;
            generateBtn.innerText = "Проанализировать сайт";
        }
    });

    function startStudySession(isResume = false) {
        startScreen.style.display = 'none';
        studyScreen.style.display = 'block';
        resultsScreen.style.display = 'none';
        progressContainer.style.display = 'block';
        deckContainer.style.display = 'flex';
        
        if (!isResume) {
            currentIndex = 0;
            score = 0;
        }
        
        saveProgress(); // Сохраняем начальное состояние
        showCard(currentIndex);
    }

    function showCard(index) {
        progressText.innerText = `${index + 1} из ${flashcards.length}`;
        progressFill.style.width = `${((index + 1) / flashcards.length) * 100}%`;

        activeCard.classList.remove('revealed');
        actionButtons.style.display = 'none';

        questionText.innerText = flashcards[index].question;
        answerText.innerText = flashcards[index].answer;
    }

    activeCard.addEventListener('click', () => {
        if (!activeCard.classList.contains('revealed')) {
            activeCard.classList.add('revealed');
            actionButtons.style.display = 'flex'; 
        }
    });

    btnCorrect.addEventListener('click', (e) => {
        e.stopPropagation();
        score++;
        nextCard();
    });

    btnWrong.addEventListener('click', (e) => {
        e.stopPropagation();
        nextCard();
    });

    function nextCard() {
        currentIndex++;
        saveProgress(); // Сохраняем прогресс после каждого ответа

        if (currentIndex < flashcards.length) {
            showCard(currentIndex);
        } else {
            showResults();
        }
    }

    function showResults() {
        studyScreen.style.display = 'none';
        resultsScreen.style.display = 'block';
        
        const percentage = Math.round((score / flashcards.length) * 100);
        scoreCircle.innerText = `${percentage}%`;
        scoreText.innerText = `Вы запомнили ${score} из ${flashcards.length} карточек.`;
    }

    restartBtn.addEventListener('click', () => {
        // Очищаем сохранение при начале новой сессии
        chrome.storage.local.remove(['savedCards', 'savedIndex', 'savedScore']);
        
        generateBtn.disabled = false;
        generateBtn.innerText = "Проанализировать сайт";
        statusMsg.textContent = "Готов к созданию карточек";
        
        resultsScreen.style.display = 'none';
        startScreen.style.display = 'block';
    });
});