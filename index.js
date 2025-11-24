require('dotenv').config();

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-2.5-flash"; // atau model lain

async function callGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

  const body = {
    contents: [
      {
        parts: [
          { text: prompt }
        ]
      }
    ]
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    console.error("Error status:", response.status);
    console.error(await response.text());
    throw new Error("Request failed");
  }

  const data = await response.json();

  // Extract output text
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "(no result)";
}

(async () => {
  try {
    const result = await callGemini("jelaskan siapa pembunuh pertama di dunia");
    console.log("Response:", result);
  } catch (err) {
    console.error(err);
  }
})();
