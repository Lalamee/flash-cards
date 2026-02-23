from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
import json
import re

app = Flask(__name__)
CORS(app)

# ==========================================
# ВСТАВЬ СЮДА СВОЙ КЛЮЧ ОТ GEMINI API
# Получить бесплатно можно на: https://aistudio.google.com/app/apikey
# ==========================================
GEMINI_API_KEY = "ТВОЙ_КЛЮЧ"

@app.route('/generate', methods=['POST'])
def generate_cards():
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({"error": "Текст не предоставлен"}), 400

    text = data['text']
    amount_type = data.get('amount', 'medium') # Получаем желаемый объем

    if len(text) < 50:
        return jsonify({"error": "Слишком мало текста для анализа"}), 400

    # Настраиваем промпт в зависимости от выбранного объема
    if amount_type == 'small':
        amount_instruction = "Создай от 3 до 5 самых главных карточек. Выдели только ключевую суть."
        text = text[:10000] # Меньше текста - меньше токенов
    elif amount_type == 'large':
        amount_instruction = "Создай максимально возможное количество качественных карточек (от 20 до 30 штук). Выжми из текста максимум полезной информации."
        text = text[:50000] # Берем огромный кусок
    else:
        amount_instruction = "Создай оптимальное количество карточек (около 10-15 штук) для базового понимания темы."
        text = text[:25000] # Средний объем

    prompt = f"""Действуй как профессиональный преподаватель. Прочитай и проанализируй весь предоставленный ниже текст. 
    Твоя задача — составить подробный набор учебных карточек для подготовки к экзамену. 
    {amount_instruction}
    Каждая карточка должна содержать четкий вопрос и понятный ответ.
    ВЕРНИ ТОЛЬКО JSON массив объектов с ключами "question" и "answer". Никакого другого текста, объяснений или приветствий.
    Текст: {text}"""

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.4, 
        }
    }

    try:
        print(f"Подключаюсь к ИИ (Google Gemini 2.5 Flash). Объем: {amount_type}, Символов: {len(text)}...")
        
        response = requests.post(
            url, 
            json=payload, 
            headers={"Content-Type": "application/json"}, 
            timeout=60
        )

        if response.status_code != 200:
            print(f"❌ Ошибка API ({response.status_code}): {response.text}")
            if response.status_code == 400:
                return jsonify({"error": "Неверный запрос. Проверьте правильность API ключа или доступность модели."}), 400
            elif response.status_code == 403:
                return jsonify({"error": "Доступ запрещен (403). Включите VPN, Google блокирует ваш IP!"}), 403
            elif response.status_code == 404:
                 return jsonify({"error": "Модель ИИ не найдена (404). Убедитесь, что модель доступна в вашем регионе."}), 404
            else:
                return jsonify({"error": f"Ошибка сервера Google: {response.status_code}"}), 500

        resp_json = response.json()
        raw_text = resp_json.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
        
        if not raw_text:
            return jsonify({"error": "ИИ вернул пустой ответ."}), 500

        print("✅ Ответ от ИИ получен. Очищаю данные...")

        clean_text = raw_text.replace('```json', '').replace('```', '').strip()

        json_match = re.search(r'\[\s*\{[\s\S]*\}\s*\]', clean_text)
        
        if not json_match:
            print(f"Сырой ответ ИИ: {raw_text}")
            return jsonify({"error": "ИИ вернул ответ в неверном формате. Попробуйте снова."}), 500

        cards = json.loads(json_match.group(0))
        print(f"🎉 Успешно сгенерировано {len(cards)} карточек.")
        
        return jsonify({"cards": cards})

    except requests.exceptions.ConnectionError:
        print("❌ Ошибка соединения! Скорее всего провайдер заблокировал доступ к Google. Включите VPN!")
        return jsonify({"error": "Нет связи с Google API. Обязательно включите VPN на вашем компьютере!"}), 500
    except requests.exceptions.Timeout:
        return jsonify({"error": "Превышено время ожидания. Текст слишком большой, ИИ не успел ответить за 60 секунд."}), 504
    except Exception as e:
        print(f"❌ Внутренняя ошибка: {e}")
        return jsonify({"error": f"Ошибка: {str(e)}"}), 500

if __name__ == '__main__':
    print("🚀 Локальный сервер запущен на http://127.0.0.1:5000")

    if "ТВОЙ_КЛЮЧ" in GEMINI_API_KEY:
        print("⚠️ ВНИМАНИЕ: Вы не заменили GEMINI_API_KEY в коде!")

    print("Ожидание запросов от браузерного расширения...")
    app.run(port=5000, debug=True)