
import { useEffect, useState } from "react";
import "./App.css";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const TOTAL_ROUNDS = 2; // 開發測試用，正式研究輪數之後再決定

const roles = [
  {
    number: "01",
    name: "Starter",
    chinese: "發起者",
    description: "提出核心問題，建立討論起點。",
    responsibility: "提出問題、建立初始觀點，設定討論方向。",
  },
  {
    number: "02",
    name: "Moderator",
    chinese: "主持者",
    description: "維持討論焦點，推動討論進程。",
    responsibility: "掌握討論焦點、釐清意見差異，推動討論。",
  },
  {
    number: "03",
    name: "Supporter",
    chinese: "支持者",
    description: "補充證據，延伸他人觀點。",
    responsibility: "承接他人觀點，補充證據並延伸想法。",
  },
  {
    number: "04",
    name: "Arguer",
    chinese: "論證者",
    description: "建構主張，檢驗不同論點。",
    responsibility: "提出主張與理由，評估反方論點。",
  },
  {
    number: "05",
    name: "Summarizer",
    chinese: "總結者",
    description: "整合觀點，整理共識與分歧。",
    responsibility: "整理核心觀點，辨識共識與分歧。",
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

// 開發階段暫時使用的 AI 模擬發言
// 後續接入 LLM 後，會由真正的 AI Agent 產生內容
const mockAgentMessages = {
  Starter:
    "我們今天要討論的問題是：大學課程是否應該全面導入生成式 AI？我認為可以先從學習成效與學生自主思考兩個面向來討論。",
  Supporter:
    "我想補充前面的觀點。生成式 AI 可以協助學生整理資料、理解較困難的概念，但使用者仍需要判斷資訊是否正確，不能完全依賴工具。",
  Arguer:
    "我認為全面導入 AI 仍然有風險。如果學生直接使用 AI 完成作業，可能減少自行分析與推理的機會。因此，導入方式和評量制度也很重要。",
  Summarizer:
    "目前的討論指出，生成式 AI 能提供學習協助，但也可能帶來過度依賴的問題。接下來可以進一步釐清如何兼顧工具使用與自主學習。",
  Moderator:
    "目前出現了支持 AI 輔助學習與擔心過度依賴兩種觀點。我們可以進一步討論：教師應該如何設計課程規範，才能兼顧兩者？",
};

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [currentPage, setCurrentPage] = useState("home");
  const [selectedRole, setSelectedRole] = useState(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [apiResult, setApiResult] = useState(null);
  const [apiError, setApiError] = useState("");

  // 討論頁面狀態
  const [discussionTopic] = useState(
    "大學課程是否應該全面導入生成式 AI？"
  );
  const [messages, setMessages] = useState([]);
  const [studentInput, setStudentInput] = useState("");
  const [turnIndex, setTurnIndex] = useState(0);
  const [currentSpeaker, setCurrentSpeaker] = useState(null);
  const [currentRound, setCurrentRound] = useState(1);
  const [discussionFinished, setDiscussionFinished] = useState(false);
  const [discussionLoading, setDiscussionLoading] = useState(false);
  const [discussionError, setDiscussionError] = useState("");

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

  const aiRoles = selectedRole
    ? roles.filter((role) => role.name !== selectedRole.name)
    : [];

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

  // 向後端詢問指定 turn_index 的發言者
  async function requestNextTurn(index) {
    const response = await fetch(
      `${API_BASE_URL}/api/discussion/next-turn`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          student_role: selectedRole.name,
          turn_index: index,
          total_rounds: TOTAL_ROUNDS,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "無法取得下一位發言者");
    }

    return data;
  }

  // 依照後端安排，連續處理 AI 發言，直到輪到學生或討論結束
  async function advanceDiscussion(startIndex) {
    setDiscussionLoading(true);
    setDiscussionError("");

    try {
      let index = startIndex;

      while (true) {
        const result = await requestNextTurn(index);

        if (result.is_finished) {
          setCurrentSpeaker(null);
          setDiscussionFinished(true);
          setTurnIndex(index);
          break;
        }

        setCurrentRound(result.round_number);

        if (result.speaker_type === "student") {
          setCurrentSpeaker(result.speaker_role);
          setTurnIndex(index);
          break;
        }

        const role = roles.find(
          (item) => item.name === result.speaker_role
        );

        const aiMessage = {
          id: `${index}-${result.speaker_role}`,
          role: result.speaker_role,
          chinese: role?.chinese || "",
          speakerType: "ai",
          content:
            mockAgentMessages[result.speaker_role] ||
            "我想針對目前的討論補充一些看法。",
          round: result.round_number,
        };

        setMessages((previous) => [...previous, aiMessage]);

        // 下一次查詢由後端決定，不在前端自行推算角色順序
        index = result.next_turn_index;
      }
    } catch (error) {
      setDiscussionError(error.message || "討論流程發生錯誤");
    } finally {
      setDiscussionLoading(false);
    }
  }

  async function startTraining() {
    if (!selectedRole || !selectedDifficulty || submitting) return;

    setSubmitting(true);
    setApiError("");
    setApiResult(null);

    try {
      const response = await fetch(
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

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "訓練設定傳送失敗");
      }

      setApiResult(data.training_config);

      // 初始化討論狀態
      setMessages([]);
      setStudentInput("");
      setTurnIndex(0);
      setCurrentSpeaker(null);
      setCurrentRound(1);
      setDiscussionFinished(false);
      setDiscussionError("");

      // 先切換頁面，再依照後端的安排開始討論
      setCurrentPage("discussion");
      await advanceDiscussion(0);
    } catch (error) {
      setApiError(
        error.message || "無法連接後端，請確認伺服器是否正常運作。"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submitStudentMessage() {
    const content = studentInput.trim();

    if (
      !content ||
      !currentSpeaker ||
      currentSpeaker !== selectedRole.name ||
      discussionLoading ||
      discussionFinished
    ) {
      return;
    }

    const role = roles.find(
      (item) => item.name === selectedRole.name
    );

    const studentMessage = {
      id: `student-${turnIndex}`,
      role: selectedRole.name,
      chinese: role?.chinese || "",
      speakerType: "student",
      content,
      round: currentRound,
    };

    setMessages((previous) => [...previous, studentMessage]);
    setStudentInput("");
    setCurrentSpeaker(null);

    // 學生完成發言後，請後端安排下一位
    await advanceDiscussion(turnIndex + 1);
  }

  function restartToHome() {
    setMessages([]);
    setStudentInput("");
    setCurrentSpeaker(null);
    setDiscussionFinished(false);
    setDiscussionError("");
    goHome();
  }

  return (
    <div className="app">
      <header className="navbar">
        <div
          className="brand"
          onClick={goHome}
          role="button"
          tabIndex={0}
        >
          <div className="brand-icon">5</div>
          <span>FiveRole AI</span>
        </div>

        <div className="system-status">
          <span className={`status-dot ${backendStatus}`} />
          {backendStatus === "online"
            ? "系統已連線"
            : backendStatus === "checking"
              ? "正在連線..."
              : "後端尚未連線"}
        </div>
      </header>

      {currentPage === "home" ? (
        <main className="main">
          <section className="hero">
            <div className="eyebrow">AI COLLABORATIVE LEARNING</div>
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
            <button className="start-button" onClick={goToRoleSelection}>
              開始訓練 <span>→</span>
            </button>
          </section>

          <section className="roles-section">
            <div className="section-heading">
              <div>
                <div className="eyebrow">FIVE DISCUSSION ROLES</div>
                <h2>五種討論角色</h2>
              </div>
              <p>每一種角色都有不同的討論責任</p>
            </div>

            <div className="role-grid">
              {roles.map((role) => (
                <article className="role-card" key={role.number}>
                  <span className="role-number">{role.number}</span>
                  <h3>{role.name}</h3>
                  <div className="role-chinese">{role.chinese}</div>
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
                <div className="workflow-item" key={step}>
                  <span>0{index + 1}</span>
                  <p>{step}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      ) : currentPage === "roles" ? (
        <main className="main role-selection-page">
          <button className="back-button" onClick={goHome}>
            ← 返回首頁
          </button>

          <section className="selection-heading">
            <div className="eyebrow">STEP 01 · ROLE SELECTION</div>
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
                className={`role-card selectable-card ${
                  selectedRole?.name === role.name ? "selected" : ""
                }`}
                key={role.number}
                onClick={() => setSelectedRole(role)}
              >
                <span className="role-number">{role.number}</span>
                <h3>{role.name}</h3>
                <div className="role-chinese">{role.chinese}</div>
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
                    <div className="agent-item" key={role.name}>
                      <span>{role.number}</span>
                      <div>
                        <strong>{role.name}</strong>
                        <small>{role.chinese}</small>
                      </div>
                      <span className="agent-tag">AI Agent</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="evaluator-note">
                <strong>主要評估者：{selectedRole.name} AI Agent</strong>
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
      ) : currentPage === "difficulty" ? (
        <main className="main difficulty-page">
          <button className="back-button" onClick={goBackToRoles}>
            ← 返回角色選擇
          </button>

          <section className="selection-heading">
            <div className="eyebrow">STEP 02 · DIFFICULTY SETTING</div>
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
                  selectedDifficulty?.id === difficulty.id ? "selected" : ""
                }`}
                onClick={() => setSelectedDifficulty(difficulty)}
              >
                <span className="role-number">{difficulty.number}</span>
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
              <div className="eyebrow">TRAINING CONFIGURATION</div>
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
                    {selectedDifficulty.name} · {selectedDifficulty.english}
                  </strong>
                </div>
                <div>
                  <span>AI 討論角色</span>
                  <strong>{aiRoles.map((role) => role.name).join("、")}</strong>
                </div>
                <div>
                  <span>主要評估者</span>
                  <strong>{selectedRole.name} AI Agent</strong>
                </div>
              </div>

              <button
                className="start-button continue-button"
                onClick={startTraining}
                disabled={submitting}
              >
                {submitting ? "正在建立討論..." : "確認設定並開始討論"}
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
      ) : (
        <main className="main discussion-page">
          <button className="back-button" onClick={restartToHome}>
            ← 返回首頁
          </button>

          <section className="discussion-heading">
            <div className="eyebrow">STEP 03 · DISCUSSION</div>
            <h1>角色協作討論</h1>
            <p>請依照你的角色責任參與討論，並回應其他角色的觀點。</p>
          </section>

          <section className="discussion-info">
            <div>
              <span>討論主題</span>
              <h2>{discussionTopic}</h2>
            </div>
            <div className="discussion-meta">
              <span>學生角色</span>
              <strong>
                {selectedRole?.name} · {selectedRole?.chinese}
              </strong>
              <span>訓練難度</span>
              <strong>{selectedDifficulty?.name}</strong>
            </div>
          </section>

          <section className="discussion-progress">
            <div className="progress-label">
              <span>討論進度</span>
              <strong>
                第 {Math.min(currentRound, TOTAL_ROUNDS)} / {TOTAL_ROUNDS} 輪
              </strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(
                    100,
                    (messages.length / (roles.length * TOTAL_ROUNDS)) * 100
                  )}%`,
                }}
              />
            </div>
          </section>

          <section className="discussion-layout">
            <div className="conversation-panel">
              <div className="conversation-title">
                <h2>討論紀錄</h2>
                <span>{messages.length} 則發言</span>
              </div>

              {messages.length === 0 ? (
                <div className="empty-conversation">
                  討論準備中，第一位發言者即將開始。
                </div>
              ) : (
                <div className="message-list">
                  {messages.map((message) => (
                    <article
                      className={`message-card ${
                        message.speakerType === "student"
                          ? "student-message"
                          : ""
                      }`}
                      key={message.id}
                    >
                      <div className="message-header">
                        <strong>
                          {message.role} · {message.chinese}
                        </strong>
                        <span>
                          {message.speakerType === "student"
                            ? "學生"
                            : "AI Agent"}
                          {" · "}第 {message.round} 輪
                        </span>
                      </div>
                      <p>{message.content}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <aside className="speaker-panel">
              <div className="eyebrow">CURRENT SPEAKER</div>

              {discussionFinished ? (
                <div className="finished-state">
                  <h2>討論已完成</h2>
                  <p>已達到本次測試設定的討論輪數。</p>
                </div>
              ) : discussionLoading ? (
                <div className="waiting-state">
                  <h2>正在安排發言...</h2>
                  <p>中央討論控制器正在處理發言順序。</p>
                </div>
              ) : currentSpeaker === selectedRole?.name ? (
                <div className="your-turn">
                  <span className="speaker-tag">輪到你發言</span>
                  <h2>{selectedRole.name}</h2>
                  <p>{selectedRole.chinese}</p>
                  <textarea
                    value={studentInput}
                    onChange={(event) => setStudentInput(event.target.value)}
                    placeholder="請輸入你的討論內容..."
                    rows={6}
                    maxLength={1000}
                  />
                  <div className="input-footer">
                    <span>{studentInput.length} / 1000</span>
                    <button
                      className="start-button"
                      onClick={submitStudentMessage}
                      disabled={!studentInput.trim() || discussionLoading}
                    >
                      送出發言 →
                    </button>
                  </div>
                </div>
              ) : (
                <div className="waiting-state">
                  <h2>{currentSpeaker || "等待中"}</h2>
                  <p>目前不是你的發言回合。</p>
                </div>
              )}

              {discussionError && (
                <div className="api-error">
                  <strong>討論流程發生錯誤</strong>
                  <p>{discussionError}</p>
                  <button
                    className="retry-button"
                    onClick={() => advanceDiscussion(turnIndex)}
                  >
                    重試
                  </button>
                </div>
              )}

              {discussionFinished && (
                <button
                  className="start-button"
                  onClick={restartToHome}
                >
                  返回首頁
                </button>
              )}
            </aside>
          </section>
        </main>
      )}

      <footer>
        FiveRole AI · Five-Role Collaborative Discussion Training System
      </footer>
    </div>
  );
}

export default App;
