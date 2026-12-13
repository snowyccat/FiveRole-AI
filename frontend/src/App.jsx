
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const TOTAL_ROUNDS = 2;

const roles = [
  {
    number: "01",
    name: "Starter",
    chinese: "發起者",
    description: "提出核心問題，建立討論起點。",
    responsibility: "提出問題、建立初始觀點，設定討論方向。",
    color: "starter",
    initial: "S",
  },
  {
    number: "02",
    name: "Moderator",
    chinese: "主持者",
    description: "維持討論焦點，推動討論進程。",
    responsibility: "掌握討論焦點、釐清意見差異，推動討論。",
    color: "moderator",
    initial: "M",
  },
  {
    number: "03",
    name: "Supporter",
    chinese: "支持者",
    description: "補充證據，延伸他人觀點。",
    responsibility: "承接他人觀點，補充證據並延伸想法。",
    color: "supporter",
    initial: "U",
  },
  {
    number: "04",
    name: "Arguer",
    chinese: "論證者",
    description: "建構主張，檢驗不同論點。",
    responsibility: "提出主張與理由，評估反方論點。",
    color: "arguer",
    initial: "A",
  },
  {
    number: "05",
    name: "Summarizer",
    chinese: "總結者",
    description: "整合觀點，整理共識與分歧。",
    responsibility: "整理核心觀點，辨識共識與分歧。",
    color: "summarizer",
    initial: "Z",
  },
];

const difficulties = [
  {
    id: "beginner",
    number: "01",
    name: "初級",
    english: "Beginner",
    description: "從熟悉的生活情境出發，練習表達基本觀點。",
    features: [
      "生活化、容易理解的討論主題",
      "觀點相對明確",
      "著重基本表達與觀點提出",
    ],
  },
  {
    id: "intermediate",
    number: "02",
    name: "中級",
    english: "Intermediate",
    description: "分析不同立場，練習提出理由與回應他人觀點。",
    features: [
      "需要比較不同立場",
      "需要提出理由與相關證據",
      "著重觀點承接與論證",
    ],
  },
  {
    id: "advanced",
    number: "03",
    name: "高級",
    english: "Advanced",
    description: "面對較複雜的議題，練習多角度分析與證據評估。",
    features: [
      "涉及多方立場與複雜議題",
      "需要評估證據與推論",
      "著重反方檢驗與觀點整合",
    ],
  },
];

function getRole(roleName) {
  return roles.find((role) => role.name === roleName);
}

// 依照 AI Agent 發言長度計算閱讀時間
// 約每 6 個字閱讀 1 秒，最短 6 秒，最長 25 秒
function getReadingSeconds(content) {
  return Math.min(
    25,
    Math.max(6, Math.ceil((content?.length || 0) / 6))
  );
}

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [currentPage, setCurrentPage] = useState("home");
  const [selectedRole, setSelectedRole] = useState(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [apiResult, setApiResult] = useState(null);
  const [apiError, setApiError] = useState("");

  // 討論題目由後端 Gemini 產生
  const [discussionTopic, setDiscussionTopic] = useState("");

  const [messages, setMessages] = useState([]);
  const [studentInput, setStudentInput] = useState("");
  const [turnIndex, setTurnIndex] = useState(0);
  const [currentSpeaker, setCurrentSpeaker] = useState(null);
  const [currentRound, setCurrentRound] = useState(1);
  const [discussionFinished, setDiscussionFinished] = useState(false);
  const [discussionLoading, setDiscussionLoading] = useState(false);
  const [discussionError, setDiscussionError] = useState("");
  const [sessionId, setSessionId] = useState(null);

  // AI Agent 閱讀倒數
  const [readingCountdown, setReadingCountdown] = useState(0);
  const [readingRole, setReadingRole] = useState("");

  // 語音輸入
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const recognitionRef = useRef(null);

  // 防止已經離開討論頁面後，舊的討論流程繼續執行
  const discussionRunRef = useRef(0);

  // 保存目前閱讀倒數的計時器與 Promise
  const readingWaitRef = useRef(null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend connection failed");
        }

        return response.json();
      })
      .then((data) => setBackendStatus(data.status))
      .catch(() => setBackendStatus("offline"));
  }, []);

  // 離開頁面時停止語音辨識及閱讀倒數
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();

      const pending = readingWaitRef.current;

      if (pending) {
        clearTimeout(pending.timeoutId);
        readingWaitRef.current = null;
        pending.resolve(false);
      }
    };
  }, []);

  const aiRoles = selectedRole
    ? roles.filter((role) => role.name !== selectedRole.name)
    : [];

  const progress = Math.min(
    100,
    (messages.length / (roles.length * TOTAL_ROUNDS)) * 100
  );

  function goHome() {
    setCurrentPage("home");
    setSelectedRole(null);
    setSelectedDifficulty(null);
    setApiResult(null);
    setApiError("");
  }

  function goToRoleSelection() {
    setCurrentPage("roles");
    setSelectedRole(null);
    setSelectedDifficulty(null);
  }

  function goToDifficulty() {
    if (!selectedRole) return;

    setSelectedDifficulty(null);
    setCurrentPage("difficulty");
  }

  function goBackToRoles() {
    setSelectedDifficulty(null);
    setCurrentPage("roles");
  }

  async function requestJson(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data.detail;

      throw new Error(
        typeof detail === "string"
          ? detail
          : detail?.[0]?.msg ||
              `伺服器請求失敗（HTTP ${response.status}）`
      );
    }

    return data;
  }

  // ==========================================
  // 建立討論 Session
  // ==========================================

  async function createDiscussionSession() {
    const data = await requestJson(`${API_BASE_URL}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        student_role: selectedRole.name,
        difficulty: selectedDifficulty.id,
        total_rounds: TOTAL_ROUNDS,
      }),
    });

    const newSessionId =
      data.session?.id || data.id || data.session_id;

    const generatedTopic = data.session?.topic;

    if (!newSessionId) {
      throw new Error(
        "後端已回應，但沒有回傳 Session ID。"
      );
    }

    if (
      typeof generatedTopic !== "string" ||
      !generatedTopic.trim()
    ) {
      throw new Error(
        "討論 Session 已建立，但沒有取得 AI 產生的討論題目。"
      );
    }

    setSessionId(newSessionId);
    setDiscussionTopic(generatedTopic.trim());

    return newSessionId;
  }

  // ==========================================
  // 儲存真人發言
  // ==========================================

  async function saveStudentMessage(
    index,
    roundNumber,
    content,
    activeSessionId
  ) {
    if (!activeSessionId) {
      throw new Error(
        "找不到本次討論的 Session ID，無法儲存學生發言。"
      );
    }

    return requestJson(
      `${API_BASE_URL}/api/sessions/${activeSessionId}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turn_index: index,
          speaker_role: selectedRole.name,
          content,
        }),
      }
    );
  }

  // ==========================================
  // 完成討論
  // ==========================================

  async function completeDiscussion(activeSessionId) {
    if (!activeSessionId) return;

    await requestJson(
      `${API_BASE_URL}/api/sessions/${activeSessionId}/complete`,
      {
        method: "POST",
      }
    );
  }

  // ==========================================
  // 取得下一位發言者
  // ==========================================

  async function requestNextTurn(index) {
    return requestJson(`${API_BASE_URL}/api/discussion/next-turn`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        student_role: selectedRole.name,
        turn_index: index,
        total_rounds: TOTAL_ROUNDS,
      }),
    });
  }

  // ==========================================
  // 產生 AI Agent 發言
  // ==========================================

  async function generateAgentMessage(activeSessionId, turnIndex) {
    const response = await requestJson(
      `${API_BASE_URL}/api/sessions/${activeSessionId}/generate`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          turn_index: turnIndex,
        }),
      }
    );

    const generatedMessage = response.data;

    if (!generatedMessage || !generatedMessage.content) {
      throw new Error(
        "AI Agent 沒有回傳有效的發言內容。"
      );
    }

    return {
      id: generatedMessage.id,
      speaker_role: generatedMessage.speaker_role,
      speaker_type: generatedMessage.speaker_type,
      content: generatedMessage.content,
      round_number: generatedMessage.round_number,
      turn_index: generatedMessage.turn_index,
    };
  }

  // ==========================================
  // 結束目前閱讀等待
  // completed = true：正常閱讀完成或使用者按下下一個發言
  // completed = false：取消目前討論流程
  // ==========================================

  function finishReadingWait(completed) {
    const pending = readingWaitRef.current;

    if (!pending) return;

    clearTimeout(pending.timeoutId);

    readingWaitRef.current = null;

    setReadingCountdown(0);
    setReadingRole("");

    pending.resolve(completed);
  }

  // ==========================================
  // 使用者手動跳過閱讀倒數
  // ==========================================

  function skipReadingWait() {
    if (!readingWaitRef.current) return;

    finishReadingWait(true);
  }

  // ==========================================
  // 取消閱讀倒數
  // ==========================================

  function cancelReadingWait() {
    if (!readingWaitRef.current) {
      setReadingCountdown(0);
      setReadingRole("");
      return;
    }

    finishReadingWait(false);
  }

  // ==========================================
  // AI Agent 發言後，等待使用者閱讀
  // ==========================================

  async function waitForReading(content, roleName, runId) {
    const seconds = getReadingSeconds(content);

    if (discussionRunRef.current !== runId) {
      return false;
    }

    // 清除可能殘留的上一個閱讀等待
    cancelReadingWait();

    setReadingRole(roleName);
    setReadingCountdown(seconds);

    return new Promise((resolve) => {
      let remaining = seconds;

      const pending = {
        timeoutId: null,
        runId,
        resolve,
      };

      readingWaitRef.current = pending;

      function tick() {
        if (discussionRunRef.current !== runId) {
          finishReadingWait(false);
          return;
        }

        remaining -= 1;

        if (remaining <= 0) {
          finishReadingWait(true);
          return;
        }

        setReadingCountdown(remaining);

        pending.timeoutId = setTimeout(tick, 1000);
      }

      pending.timeoutId = setTimeout(tick, 1000);
    });
  }

  // ==========================================
  // 語音轉文字
  // ==========================================

  function toggleSpeechInput() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechError(
        "目前瀏覽器不支援語音輸入，請使用最新版 Google Chrome 或 Microsoft Edge。"
      );

      return;
    }

    try {
      const recognition = new SpeechRecognition();

      recognition.lang = "zh-TW";
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .slice(event.resultIndex)
          .map((result) => result[0].transcript)
          .join("");

        if (transcript.trim()) {
          setStudentInput((previous) =>
            previous
              ? `${previous}\n${transcript.trim()}`
              : transcript.trim()
          );
        }
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed") {
          setSpeechError(
            "尚未取得麥克風權限，請允許瀏覽器使用麥克風。"
          );
        } else if (event.error === "no-speech") {
          setSpeechError(
            "沒有偵測到語音，請再試一次。"
          );
        } else if (event.error !== "aborted") {
          setSpeechError(
            "語音辨識發生問題，請重新嘗試。"
          );
        }

        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;

      setSpeechError("");
      setIsListening(true);

      recognition.start();
    } catch (error) {
      setIsListening(false);
      setSpeechError(
        "無法啟動語音輸入，請重新嘗試。"
      );
    }
  }

  // ==========================================
  // 安排 AI 與真人的發言順序
  // ==========================================

  async function advanceDiscussion(
    startIndex,
    activeSessionId = sessionId
  ) {
    const runId = discussionRunRef.current;

    setDiscussionLoading(true);
    setDiscussionError("");

    try {
      let index = startIndex;

      while (true) {
        if (discussionRunRef.current !== runId) {
          return;
        }

        const result = await requestNextTurn(index);

        if (discussionRunRef.current !== runId) {
          return;
        }

        // 所有角色完成所有輪次
        if (result.is_finished) {
          await completeDiscussion(activeSessionId);

          if (discussionRunRef.current !== runId) {
            return;
          }

          setCurrentSpeaker(null);
          setDiscussionFinished(true);
          setTurnIndex(index);

          break;
        }

        setCurrentRound(result.round_number);

        // 輪到真人時，停止 AI 自動發言
        if (result.speaker_type === "student") {
          setCurrentSpeaker(result.speaker_role);
          setTurnIndex(index);

          break;
        }

        // 先記錄目前 AI 回合，讓發生錯誤時能從該回合重試
        setTurnIndex(index);
        setCurrentSpeaker(null);

        // 生成 AI Agent 發言
        const generated = await generateAgentMessage(
          activeSessionId,
          index
        );

        if (discussionRunRef.current !== runId) {
          return;
        }

        const role = getRole(
          generated.speaker_role || result.speaker_role
        );

        const aiMessage = {
          id:
            generated.id ||
            `${index}-${result.speaker_role}`,
          role:
            generated.speaker_role ||
            result.speaker_role,
          chinese: role?.chinese || "",
          speakerType: "ai",
          content: generated.content,
          round:
            generated.round_number ??
            result.round_number,
        };

        if (!aiMessage.content) {
          throw new Error(
            `${result.speaker_role} AI Agent 沒有回傳發言內容。`
          );
        }

        setMessages((previous) => {
          if (
            previous.some(
              (message) =>
                String(message.id) ===
                String(aiMessage.id)
            )
          ) {
            return previous;
          }

          return [...previous, aiMessage];
        });

        // AI 發言完成後，等待閱讀或由使用者手動跳過
        const readingCompleted = await waitForReading(
          aiMessage.content,
          `${aiMessage.role} · ${aiMessage.chinese}`,
          runId
        );

        if (!readingCompleted) {
          return;
        }

        if (discussionRunRef.current !== runId) {
          return;
        }

        // 閱讀結束，進入下一位角色
        index = result.next_turn_index;
        setTurnIndex(index);
      }
    } catch (error) {
      if (discussionRunRef.current === runId) {
        setDiscussionError(
          error.message || "討論流程發生錯誤"
        );
      }
    } finally {
      if (discussionRunRef.current === runId) {
        setDiscussionLoading(false);
      }
    }
  }

  // ==========================================
  // 開始訓練
  // ==========================================

  async function startTraining() {
    if (
      !selectedRole ||
      !selectedDifficulty ||
      submitting
    ) {
      return;
    }

    // 取消上一場可能尚未結束的討論流程
    discussionRunRef.current += 1;
    cancelReadingWait();

    setSubmitting(true);
    setApiError("");
    setApiResult(null);

    try {
      const data = await requestJson(
        `${API_BASE_URL}/api/training/config`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            student_role: selectedRole.name,
            difficulty: selectedDifficulty.id,
          }),
        }
      );

      setApiResult(data.training_config);

      // 重設討論狀態
      setMessages([]);
      setStudentInput("");
      setTurnIndex(0);
      setCurrentSpeaker(null);
      setCurrentRound(1);
      setDiscussionFinished(false);
      setDiscussionLoading(false);
      setDiscussionError("");
      setSessionId(null);

      // 清空上一場題目，等待後端產生新題目
      setDiscussionTopic("");

      // 重設閱讀倒數
      setReadingCountdown(0);
      setReadingRole("");

      // 重設語音輸入
      recognitionRef.current?.stop();
      setIsListening(false);
      setSpeechError("");

      // 建立新 Session，由後端 Gemini 自動產生題目
      const newSessionId =
        await createDiscussionSession();

      setCurrentPage("discussion");

      // 開始第一輪討論
      await advanceDiscussion(0, newSessionId);
    } catch (error) {
      setApiError(
        error.message ||
          "無法連接後端，請確認伺服器是否正常運作。"
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ==========================================
  // 真人提交發言
  // ==========================================

  async function submitStudentMessage() {
    const content = studentInput.trim();

    if (
      !content ||
      !currentSpeaker ||
      currentSpeaker !== selectedRole?.name ||
      discussionLoading ||
      discussionFinished
    ) {
      return;
    }

    // 送出前停止語音辨識
    recognitionRef.current?.stop();
    setIsListening(false);
    setSpeechError("");

    const role = getRole(selectedRole.name);

    setDiscussionLoading(true);
    setDiscussionError("");

    try {
      const saved = await saveStudentMessage(
        turnIndex,
        currentRound,
        content,
        sessionId
      );

      const studentMessage = {
        id: saved.data?.id || saved.id || `student-${turnIndex}`,
        role: selectedRole.name,
        chinese: role?.chinese || "",
        speakerType: "student",
        content: saved.data?.content || saved.content || content,
        round: saved.data?.round_number ?? saved.round_number ?? currentRound,
      };

      setMessages((previous) => [
        ...previous,
        studentMessage,
      ]);

      setStudentInput("");
      setCurrentSpeaker(null);

      await advanceDiscussion(
        turnIndex + 1,
        sessionId
      );
    } catch (error) {
      setDiscussionError(
        error.message ||
          "學生發言儲存失敗，請重試。"
      );
    } finally {
      setDiscussionLoading(false);
    }
  }

  // ==========================================
  // 結束討論並返回首頁
  // ==========================================

  function restartToHome() {
    // 取消目前進行中的討論流程
    discussionRunRef.current += 1;

    // 取消閱讀倒數
    cancelReadingWait();

    // 停止語音辨識
    recognitionRef.current?.stop();
    setIsListening(false);
    setSpeechError("");

    // 清除討論內容
    setMessages([]);
    setStudentInput("");
    setCurrentSpeaker(null);
    setDiscussionFinished(false);
    setDiscussionLoading(false);
    setDiscussionError("");
    setSessionId(null);
    setTurnIndex(0);
    setCurrentRound(1);
    setDiscussionTopic("");

    // 清除閱讀倒數
    setReadingCountdown(0);
    setReadingRole("");

    goHome();
  }

  // ==========================================
  // Navbar
  // ==========================================

  function renderNavbar() {
    return (
      <header className="navbar">
        <button
          className="brand"
          onClick={goHome}
          type="button"
        >
          <span className="brand-icon">5</span>
          <span>FiveRole AI</span>
        </button>

        <div className="system-status">
          <span
            className={`status-dot ${backendStatus}`}
          />

          {backendStatus === "online"
            ? "系統已連線"
            : backendStatus === "checking"
              ? "正在連線..."
              : "後端尚未連線"}
        </div>
      </header>
    );
  }

  // ==========================================
  // Footer
  // ==========================================

  function renderFooter() {
    return (
      <footer>
        FiveRole AI · Five-Role Collaborative Discussion Training System
      </footer>
    );
  }

  // ==========================================
  // 首頁
  // ==========================================

  function renderHome() {
    return (
      <main className="main">
        <section className="hero">
          <div className="eyebrow">
            AI COLLABORATIVE LEARNING
          </div>

          <h1>
            FiveRole
            <br />
            <span>AI Training System</span>
          </h1>

          <p className="description">
            透過五種討論角色與 AI Agent 協作，
            <br />
            培養學生的討論、思辨與論證能力。
          </p>

          <button
            className="start-button"
            onClick={goToRoleSelection}
          >
            開始訓練 <span>→</span>
          </button>
        </section>

        <section className="roles-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                FIVE DISCUSSION ROLES
              </div>
              <h2>五種討論角色</h2>
            </div>

            <p>每一種角色都有不同的討論責任</p>
          </div>

          <div className="role-grid">
            {roles.map((role) => (
              <article
                className={`role-card role-${role.color}`}
                key={role.number}
              >
                <span className="role-number">
                  {role.number}
                </span>

                <h3>{role.name}</h3>

                <div className="role-chinese">
                  {role.chinese}
                </div>

                <p>{role.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="workflow">
          <div className="eyebrow">HOW IT WORKS</div>
          <h2>訓練流程</h2>

          <div className="workflow-grid">
            {[
              "選擇討論角色",
              "設定訓練難度",
              "與四個 AI Agent 討論",
              "取得能力評估報告",
            ].map((step, index) => (
              <div
                className="workflow-item"
                key={step}
              >
                <span>0{index + 1}</span>
                <p>{step}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    );
  }

  // ==========================================
  // 角色選擇
  // ==========================================

  function renderRoleSelection() {
    return (
      <main className="main selection-page">
        <button
          className="back-button"
          onClick={goHome}
        >
          ← 返回首頁
        </button>

        <section className="selection-heading">
          <div className="eyebrow">
            STEP 01 · ROLE SELECTION
          </div>

          <h1>選擇你的討論角色</h1>

          <p>
            請選擇本次討論中要扮演的角色。
            <br />
            其餘四種角色將由 AI Agent 負責。
          </p>
        </section>

        <section className="role-grid selection-grid">
          {roles.map((role) => (
            <button
              type="button"
              className={`role-card role-${role.color} selectable-card ${
                selectedRole?.name === role.name
                  ? "selected"
                  : ""
              }`}
              key={role.number}
              onClick={() => setSelectedRole(role)}
            >
              <span className="role-number">
                {role.number}
              </span>

              <h3>{role.name}</h3>

              <div className="role-chinese">
                {role.chinese}
              </div>

              <p>{role.description}</p>

              <span className="select-label">
                {selectedRole?.name === role.name
                  ? "✓ 已選擇"
                  : "選擇此角色"}
              </span>
            </button>
          ))}
        </section>

        {selectedRole && (
          <section className="selection-result">
            <div className="eyebrow">YOUR ROLE</div>

            <h2>
              {selectedRole.name}
              <span> · {selectedRole.chinese}</span>
            </h2>

            <p className="selected-description">
              {selectedRole.responsibility}
            </p>

            <div className="agent-panel">
              <h3>本次討論的四個 AI Agent</h3>
              <p>以下四個角色將與你共同參與討論：</p>

              <div className="agent-list">
                {aiRoles.map((role) => (
                  <div
                    className={`agent-item role-${role.color}`}
                    key={role.name}
                  >
                    <span>{role.number}</span>

                    <div>
                      <strong>{role.name}</strong>
                      <small>{role.chinese}</small>
                    </div>

                    <span className="agent-tag">
                      AI Agent
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="evaluator-note">
              <strong>
                主要評估者：{selectedRole.name} AI Agent
              </strong>

              <p>
                此角色的 AI Agent 不參與本次討論，將於討論結束後，
                根據你的對話表現進行主要能力評估。
              </p>
            </div>

            <button
              className="start-button continue-button"
              onClick={goToDifficulty}
            >
              確認角色，繼續設定 <span>→</span>
            </button>
          </section>
        )}
      </main>
    );
  }

  // ==========================================
  // 難度選擇
  // ==========================================

  function renderDifficulty() {
    return (
      <main className="main difficulty-page">
        <button
          className="back-button"
          onClick={goBackToRoles}
        >
          ← 返回角色選擇
        </button>

        <section className="selection-heading">
          <div className="eyebrow">
            STEP 02 · DIFFICULTY SETTING
          </div>

          <h1>選擇訓練難度</h1>

          <p>
            請依照你希望挑戰的程度，選擇本次討論的難度。
            <br />
            不同難度會影響後續討論主題的複雜程度。
          </p>
        </section>

        <section className="difficulty-grid">
          {difficulties.map((difficulty) => (
            <button
              type="button"
              key={difficulty.id}
              className={`difficulty-card ${
                selectedDifficulty?.id === difficulty.id
                  ? "selected"
                  : ""
              }`}
              onClick={() =>
                setSelectedDifficulty(difficulty)
              }
            >
              <span className="role-number">
                {difficulty.number}
              </span>

              <h2>{difficulty.name}</h2>

              <div className="difficulty-english">
                {difficulty.english}
              </div>

              <p>{difficulty.description}</p>

              <ul>
                {difficulty.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>

              <span className="select-label">
                {selectedDifficulty?.id === difficulty.id
                  ? "✓ 已選擇"
                  : "選擇此難度"}
              </span>
            </button>
          ))}
        </section>

        {selectedDifficulty && (
          <section className="selection-result difficulty-summary">
            <div className="eyebrow">
              TRAINING CONFIGURATION
            </div>

            <h2>訓練設定確認</h2>

            <div className="config-list">
              <div>
                <span>學生角色</span>
                <strong>
                  {selectedRole.name} · {selectedRole.chinese}
                </strong>
              </div>

              <div>
                <span>訓練難度</span>
                <strong>
                  {selectedDifficulty.name} ·{" "}
                  {selectedDifficulty.english}
                </strong>
              </div>

              <div>
                <span>AI 討論角色</span>
                <strong>
                  {aiRoles
                    .map((role) => role.name)
                    .join("、")}
                </strong>
              </div>

              <div>
                <span>主要評估者</span>
                <strong>
                  {selectedRole.name} AI Agent
                </strong>
              </div>
            </div>

            <button
              className="start-button continue-button"
              onClick={startTraining}
              disabled={submitting}
            >
              {submitting
                ? "正在建立討論..."
                : "確認設定並開始討論"}

              {!submitting && <span>→</span>}
            </button>

            {apiError && (
              <div className="api-error">
                <strong>設定傳送失敗</strong>
                <p>{apiError}</p>
              </div>
            )}
          </section>
        )}
      </main>
    );
  }

  // ==========================================
  // 討論參與者
  // ==========================================

  function renderParticipants() {
    return (
      <div className="participant-strip">
        {roles.map((role) => {
          const isStudent =
            selectedRole?.name === role.name;

          return (
            <div
              className={`participant-chip role-${role.color} ${
                isStudent ? "participant-student" : ""
              }`}
              key={role.name}
            >
              <span className="participant-avatar">
                {role.initial}
              </span>

              <span className="participant-info">
                <strong>{role.name}</strong>
                <small>
                  {isStudent ? "你 · 真人" : "AI Agent"}
                </small>
              </span>

              {isStudent && (
                <span className="you-indicator">你</span>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // ==========================================
  // 單則發言卡片
  // ==========================================

  function renderMessage(message, index) {
    const role = getRole(message.role);
    const isStudent =
      message.speakerType === "student";

    return (
      <article
        className={`message-card role-${role?.color || "default"} ${
          isStudent ? "student-message" : ""
        }`}
        key={message.id || `${message.role}-${index}`}
      >
        <div className="message-accent" />

        <div className="message-content">
          <div className="message-header">
            <div className="message-identity">
              <span className="message-avatar">
                {role?.initial || "?"}
              </span>

              <div className="message-person">
                <strong>{message.role}</strong>
                <span>{message.chinese}</span>
              </div>
            </div>

            <div className="message-labels">
              <span
                className={`speaker-type ${
                  isStudent ? "human" : "ai"
                }`}
              >
                {isStudent ? "真人發言" : "AI Agent"}
              </span>

              <span className="message-round">
                第 {message.round} 輪
              </span>
            </div>
          </div>

          <div className="message-body">
            {message.content}
          </div>
        </div>
      </article>
    );
  }

  // ==========================================
  // 討論對話紀錄
  // ==========================================

  function renderConversation() {
    if (messages.length === 0) {
      return (
        <div className="empty-conversation">
          <div className="empty-icon">✦</div>
          <h3>討論即將開始</h3>
          <p>第一位角色正在準備發言，請稍候。</p>
        </div>
      );
    }

    return (
      <div className="message-list">
        {messages.map((message, index) => {
          const previousMessage = messages[index - 1];

          const isNewRound =
            index === 0 ||
            previousMessage?.round !== message.round;

          return (
            <div
              key={
                message.id ||
                `${message.role}-${index}`
              }
            >
              {isNewRound && (
                <div className="round-divider">
                  <span />
                  <strong>
                    第 {message.round} 輪討論
                  </strong>
                  <span />
                </div>
              )}

              {renderMessage(message, index)}
            </div>
          );
        })}

        {discussionLoading && !discussionFinished && (
          <div className="generating-indicator">
            {readingCountdown > 0 ? (
              <>
                <span className="reading-icon">
                  📖
                </span>

                <div className="reading-info">
                  <strong>
                    請閱讀 {readingRole} 的發言
                  </strong>

                  <span>
                    下一位角色將在{" "}
                    <strong className="countdown-number">
                      {readingCountdown}
                    </strong>{" "}
                    秒後發言
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="loading-dots">
                  <i />
                  <i />
                  <i />
                </span>

                <span>
                  正在準備下一位角色的發言…
                </span>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // 真人發言工作區
  // ==========================================

  function renderSpeakerPanel() {
    return (
      <aside className="speaker-panel">
        <div className="speaker-panel-heading">
          <div className="eyebrow">
            YOUR PARTICIPATION
          </div>

          <h2>發言工作區</h2>

          <p>
            在這裡查看目前狀態並提交你的發言。
          </p>
        </div>

        {discussionFinished ? (
          <div className="finished-state">
            <div className="state-icon">✓</div>

            <h3>討論已完成</h3>

            <p>
              已完成本次設定的 {TOTAL_ROUNDS} 輪討論。
            </p>

            <button
              className="start-button full-button"
              onClick={restartToHome}
            >
              返回首頁
            </button>
          </div>
        ) : discussionLoading ? (
          <div className="waiting-state">
            {readingCountdown > 0 ? (
              <>
                <div className="reading-panel-icon">
                  📖
                </div>

                <h3>閱讀角色發言</h3>

                <p>
                  請先閱讀 {readingRole} 的完整發言。
                </p>

                <div className="reading-countdown">
                  {readingCountdown}
                  <span>秒</span>
                </div>

                <p className="reading-hint">
                  倒數結束後，系統將自動安排下一位角色。
                  如果已經閱讀完畢，也可以直接進入下一位。
                </p>

                <button
                  type="button"
                  className="next-speaker-button"
                  onClick={skipReadingWait}
                >
                  下一個發言 →
                </button>
              </>
            ) : (
              <>
                <div className="state-spinner" />

                <h3>正在安排發言</h3>

                <p>
                  中央討論控制器正在處理發言順序，請稍候。
                </p>
              </>
            )}
          </div>
        ) : currentSpeaker === selectedRole?.name ? (
          <div className="your-turn">
            <div className="your-turn-status">
              <span className="live-dot" />
              輪到你發言
            </div>

            <div
              className={`current-role role-${selectedRole.color}`}
            >
              <span className="current-role-avatar">
                {selectedRole.initial}
              </span>

              <div>
                <strong>{selectedRole.name}</strong>
                <span>
                  {selectedRole.chinese} · 真人參與者
                </span>
              </div>
            </div>

            <div className="turn-instruction">
              <span>目前輪次</span>
              <strong>第 {currentRound} 輪</strong>
            </div>

            <label
              className="input-label"
              htmlFor="student-message"
            >
              你的討論內容
            </label>

            <textarea
              id="student-message"
              value={studentInput}
              onChange={(event) =>
                setStudentInput(event.target.value)
              }
              placeholder="請輸入你的觀點、理由，以及對其他角色發言的回應..."
              rows={9}
              maxLength={1000}
            />

            {/* 語音輸入控制 */}
            <div className="voice-input-controls">
              <button
                type="button"
                className={`voice-button ${
                  isListening ? "listening" : ""
                }`}
                onClick={toggleSpeechInput}
                disabled={
                  discussionLoading ||
                  discussionFinished
                }
              >
                {isListening
                  ? "■ 停止語音輸入"
                  : "🎙 開始語音輸入"}
              </button>

              <span>
                {isListening
                  ? "正在聆聽，請開始說話…"
                  : "可使用語音將發言轉成文字"}
              </span>
            </div>

            {speechError && (
              <p className="speech-error">
                {speechError}
              </p>
            )}

            <div className="input-footer">
              <span>
                {studentInput.length} / 1000 字
              </span>

              <span>請清楚表達你的想法</span>
            </div>

            <button
              className="start-button submit-button"
              onClick={submitStudentMessage}
              disabled={
                !studentInput.trim() ||
                discussionLoading
              }
            >
              送出發言 <span>→</span>
            </button>
          </div>
        ) : (
          <div className="waiting-state">
            <div className="state-spinner" />

            <h3>{currentSpeaker || "等待中"}</h3>

            <p>
              目前不是你的發言回合，請閱讀其他角色的討論內容。
            </p>
          </div>
        )}

        {discussionError && (
          <div className="api-error">
            <strong>討論流程發生錯誤</strong>

            <p>{discussionError}</p>

            <button
              className="retry-button"
              onClick={() =>
                advanceDiscussion(turnIndex, sessionId)
              }
            >
              重試
            </button>
          </div>
        )}

        <div className="role-reminder">
          <span className="eyebrow">YOUR ROLE</span>

          <strong>
            {selectedRole?.name} · {selectedRole?.chinese}
          </strong>

          <p>{selectedRole?.responsibility}</p>
        </div>
      </aside>
    );
  }

  // ==========================================
  // 討論頁面
  // ==========================================

  function renderDiscussion() {
    return (
      <main className="main discussion-page">
        <div className="discussion-topbar">
          <button
            className="back-button"
            onClick={restartToHome}
          >
            ← 結束並返回首頁
          </button>

          <div className="discussion-step">
            STEP 03 · DISCUSSION
          </div>
        </div>

        <section className="discussion-heading">
          <div>
            <div className="eyebrow">
              FIVE-ROLE COLLABORATIVE LEARNING
            </div>

            <h1>角色協作討論</h1>

            <p>
              依照你的角色責任參與討論，並回應其他角色的觀點。
            </p>
          </div>

          <div
            className={`discussion-status ${
              discussionFinished ? "completed" : ""
            }`}
          >
            <span />

            {discussionFinished
              ? "討論已完成"
              : "討論進行中"}
          </div>
        </section>

        <section className="discussion-info">
          <div className="topic-content">
            <span className="info-label">
              本次討論主題
            </span>

            <h2>
              {discussionTopic || "正在取得討論題目..."}
            </h2>
          </div>

          <div className="discussion-meta">
            <div>
              <span>你的角色</span>

              <strong>
                {selectedRole?.name} · {selectedRole?.chinese}
              </strong>
            </div>

            <div>
              <span>訓練難度</span>

              <strong>
                {selectedDifficulty?.name}
              </strong>
            </div>
          </div>
        </section>

        <section className="discussion-progress">
          <div className="progress-label">
            <span>整體討論進度</span>

            <strong>
              {messages.length} /{" "}
              {roles.length * TOTAL_ROUNDS} 則發言
            </strong>
          </div>

          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="progress-rounds">
            {Array.from(
              { length: TOTAL_ROUNDS },
              (_, index) => (
                <span
                  className={
                    currentRound >= index + 1 ||
                    discussionFinished
                      ? "round-active"
                      : ""
                  }
                  key={index}
                >
                  第 {index + 1} 輪
                </span>
              )
            )}
          </div>
        </section>

        <section className="participants-section">
          <div className="panel-section-heading">
            <div>
              <span className="eyebrow">
                PARTICIPANTS
              </span>

              <h2>討論參與者</h2>
            </div>

            <span className="participant-count">
              5 位參與者
            </span>
          </div>

          {renderParticipants()}
        </section>

        <section className="discussion-layout">
          <div className="conversation-panel">
            <div className="conversation-title">
              <div>
                <span className="eyebrow">
                  DISCUSSION TRANSCRIPT
                </span>

                <h2>完整發言紀錄</h2>

                <p>
                  依照實際發言順序排列，每位參與者都有獨立的發言卡片。
                </p>
              </div>

              <span className="message-count">
                {messages.length} 則
              </span>
            </div>

            <div className="conversation-scroll">
              {renderConversation()}
            </div>
          </div>

          {renderSpeakerPanel()}
        </section>
      </main>
    );
  }

  // ==========================================
  // 主畫面
  // ==========================================

  return (
    <div className="app">
      {renderNavbar()}

      {currentPage === "home"
        ? renderHome()
        : currentPage === "roles"
          ? renderRoleSelection()
          : currentPage === "difficulty"
            ? renderDifficulty()
            : renderDiscussion()}

      {renderFooter()}
    </div>
  );
}

export default App;
