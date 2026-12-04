
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Pause, Play, Plus, RotateCcw, Trophy, X, Check,
  Clock3, Users, Settings, Volume2
} from 'lucide-react';

type Player = { id: string; name: string; score: number };
type Phase = 'setup' | 'announcing' | 'playing' | 'paused' | 'finished';

const CATEGORIES = [
  'Animais','Frutas','Cores','Países','Cidades','Nomes de pessoas',
  'Objetos','Comidas','Profissões','Brinquedos','Transportes',
  'Personagens','Plantas','Esportes','Partes do corpo'
];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const TIMES = [5, 10, 15, 20, 30];

const uid = () => Math.random().toString(36).slice(2, 10);

const readSaved = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
};

const shuffle = <T,>(items: T[]) => {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
};

export default function App() {
  const [phase, setPhase] = useState<Phase>('setup');

  const [players, setPlayers] = useState<Player[]>(() =>
    readSaved('jdp-players', [
      { id: uid(), name: 'Jogador 1', score: 0 },
      { id: uid(), name: 'Jogador 2', score: 0 }
    ])
  );

  const [newName, setNewName] = useState('');

  const [categories, setCategories] = useState<string[]>(() =>
    readSaved('jdp-categories', [
      'Animais', 'Frutas', 'Cores', 'Comidas', 'Objetos'
    ])
  );

  const [seconds, setSeconds] = useState<number>(() =>
    readSaved('jdp-seconds', 10)
  );

  const [letter, setLetter] = useState('');
  const [category, setCategory] = useState('');
  const [current, setCurrent] = useState(0);
  const [remaining, setRemaining] = useState(10);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [letterBag, setLetterBag] = useState<string[]>([]);

  const [completedPlayers, setCompletedPlayers] = useState<string[]>([]);

  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [sound, setSound] = useState(true);

  const interval = useRef<number | undefined>(undefined);
  const speechRun = useRef(0);

  // Controle dos efeitos sonoros.
  const audioContext = useRef<AudioContext | null>(null);
  const lastCountdownSecond = useRef<number | null>(null);

  const currentPlayer = players[current];

  // Persistência das configurações.
  useEffect(() => {
    localStorage.setItem(
      'jdp-players',
      JSON.stringify(players.map(({ id, name }) => ({ id, name, score: 0 })))
    );
  }, [players]);

  useEffect(() => {
    localStorage.setItem('jdp-categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    localStorage.setItem('jdp-seconds', JSON.stringify(seconds));
  }, [seconds]);

  const sorted = useMemo(
    () => [...players].sort((a, b) => b.score - a.score),
    [players]
  );

  // Reproduz um tom usando Web Audio API.
  const playTone = useCallback((
    frequency: number,
    duration: number
  ) => {
    if (!sound || !audioContext.current) return;

    const context = audioContext.current;

    if (context.state === 'suspended') {
      void context.resume();
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.18,
      context.currentTime + 0.02
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      context.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }, [sound]);

  // Anúncio simples, utilizado para repetir instruções.
  const announce = useCallback((text: string) => {
    if (!sound || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 0.94;

    window.speechSynthesis.speak(utterance);
  }, [sound]);

  // Inicia o cronômetro e toca o sinal de início.
  const startClock = useCallback((duration: number) => {
    lastCountdownSecond.current = null;

    setDeadline(Date.now() + duration * 1000);
    setRemaining(duration);
    setPhase('playing');

    playTone(660, 0.22);
  }, [playTone]);

  // Anuncia as instruções e depois fala VALENDO.
  // O cronômetro começa somente após terminar essa segunda fala.
  const announceAndStart = useCallback((text: string) => {
    const runId = ++speechRun.current;

    setDeadline(null);
    setRemaining(seconds);
    setPhase('announcing');

    let started = false;

    const beginCountdown = () => {
      if (started || speechRun.current !== runId) return;

      started = true;
      startClock(seconds);
    };

    if (!sound || !('speechSynthesis' in window)) {
      beginCountdown();
      return;
    }

    window.speechSynthesis.cancel();

    const instructions = new SpeechSynthesisUtterance(text);
    instructions.lang = 'pt-BR';
    instructions.rate = 0.94;

    instructions.onend = () => {
      if (speechRun.current !== runId) return;

      const ready = new SpeechSynthesisUtterance('VALENDO!');
      ready.lang = 'pt-BR';
      ready.rate = 0.94;

      ready.onend = beginCountdown;
      ready.onerror = beginCountdown;

      window.speechSynthesis.speak(ready);
    };

    instructions.onerror = beginCountdown;

    window.speechSynthesis.speak(instructions);
  }, [sound, seconds, startClock]);

  // Sorteio de letras sem repetição até esgotar o alfabeto.
  const pickLetter = useCallback((bag: string[]) => {
    let available = bag;

    if (!available.length) {
      available = shuffle(LETTERS);
    }

    const chosen = available[0];

    setLetterBag(available.slice(1));

    return chosen;
  }, []);

  // Começar partida.
  const beginGame = () => {
    if (players.length < 2 || !categories.length) return;

    // Libera o áudio no navegador após a interação do usuário.
    if (!audioContext.current) {
      const AudioContextClass = window.AudioContext;

      if (AudioContextClass) {
        audioContext.current = new AudioContextClass();
      }
    }

    if (audioContext.current?.state === 'suspended') {
      void audioContext.current.resume();
    }

    speechRun.current++;
    window.speechSynthesis?.cancel();

    const resetPlayers = players.map(p => ({ ...p, score: 0 }));
    setPlayers(resetPlayers);

    const bag = shuffle(LETTERS);
    const chosenLetter = bag[0];

    const chosenCategory =
      categories[Math.floor(Math.random() * categories.length)];

    setLetterBag(bag.slice(1));
    setLetter(chosenLetter);
    setCategory(chosenCategory);
    setCurrent(0);
    setCompletedPlayers([]);
    setMessage('');

    announceAndStart(
      `É a vez de ${resetPlayers[0].name}! Letra ${chosenLetter}. Categoria ${chosenCategory}.`
    );
  };

  // Passagem de turno após acerto, erro ou tempo esgotado.
  const advanceTurn = useCallback((
    reason: 'correct' | 'error' | 'timeout'
  ) => {
    if (phase !== 'playing' || !currentPlayer) return;

    // Impede que dois eventos encerrem o mesmo turno.
    setDeadline(null);

    const nextCompleted = [...completedPlayers, currentPlayer.id];
    const nextIndex = (current + 1) % players.length;

    // Acerto: soma exatamente um ponto.
    if (reason === 'correct') {
      setPlayers(prev =>
        prev.map(p =>
          p.id === currentPlayer.id
            ? { ...p, score: p.score + 1 }
            : p
        )
      );
    }

    let announcement: string;

    // Todos já participaram: começa uma nova rodada.
    if (nextCompleted.length >= players.length) {
      const nextLetter = pickLetter(letterBag);

      const nextCategory =
        categories[Math.floor(Math.random() * categories.length)];

      setLetter(nextLetter);
      setCategory(nextCategory);
      setCompletedPlayers([]);

      if (reason === 'correct') {
        setMessage('Acertou! Ponto marcado! Nova rodada!');
      } else if (reason === 'timeout') {
        setMessage('O tempo acabou! Nova rodada!');
      } else {
        setMessage('Resposta incorreta! Nova rodada!');
      }

      announcement =
        `Todos já jogaram! Nova rodada! É a vez de ${players[nextIndex].name}. Letra ${nextLetter}. Categoria ${nextCategory}.`;

    } else {
      // Mantém a letra e a categoria para os próximos jogadores.
      setCompletedPlayers(nextCompleted);

      if (reason === 'correct') {
        setMessage(`${currentPlayer.name} acertou! Mais um ponto!`);

      } else if (reason === 'timeout') {
        setMessage('O tempo acabou!');

      } else {
        setMessage('Resposta incorreta! Passou a vez!');
      }

      announcement =
        `Agora é a vez de ${players[nextIndex].name}. Letra ${letter}. Categoria ${category}.`;
    }

    setCurrent(nextIndex);

    announceAndStart(announcement);

  }, [
    phase,
    currentPlayer,
    completedPlayers,
    current,
    players,
    letterBag,
    categories,
    pickLetter,
    letter,
    category,
    announceAndStart
  ]);

  const correct = () => advanceTurn('correct');

  const nextPlayer = (reason: 'error' | 'timeout') => {
    advanceTurn(reason);
  };

  // Pausar e continuar.
  const pause = () => {
    if (phase === 'playing') {
      const left = Math.max(
        0,
        Math.ceil(((deadline || Date.now()) - Date.now()) / 1000)
      );

      setRemaining(left);
      setDeadline(null);
      setPhase('paused');

      window.speechSynthesis?.cancel();
      speechRun.current++;

    } else if (phase === 'paused') {
      startClock(remaining);
    }
  };

  // Encerrar partida.
  const endGame = () => {
    speechRun.current++;
    setDeadline(null);
    setPhase('finished');
    window.speechSynthesis?.cancel();
  };

  // Nova partida.
  const restart = () => {
    speechRun.current++;
    window.speechSynthesis?.cancel();

    setPlayers(p => p.map(x => ({ ...x, score: 0 })));
    setPhase('setup');
    setLetter('');
    setCategory('');
    setMessage('');
    setCompletedPlayers([]);
    setDeadline(null);
  };

  // Contagem sonora dos últimos cinco segundos.
  useEffect(() => {
    if (phase !== 'playing') {
      lastCountdownSecond.current = null;
      return;
    }

    if (remaining >= 1 && remaining <= 5) {
      if (lastCountdownSecond.current !== remaining) {
        lastCountdownSecond.current = remaining;
        playTone(880, 0.10);
      }
    }
  }, [phase, remaining, playTone]);

  // Cronômetro baseado em timestamp, não em quantidade de intervalos.
  useEffect(() => {
    if (phase !== 'playing' || deadline === null) return;

    const updateClock = () => {
      const left = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / 1000)
      );

      setRemaining(left);

      if (Date.now() >= deadline) {
        if (interval.current !== undefined) {
          window.clearInterval(interval.current);
          interval.current = undefined;
        }

        advanceTurn('timeout');
      }
    };

    updateClock();

    interval.current = window.setInterval(updateClock, 100);

    return () => {
      if (interval.current !== undefined) {
        window.clearInterval(interval.current);
        interval.current = undefined;
      }
    };
  }, [phase, deadline, advanceTurn]);

  // Cadastro de jogadores.
  const addPlayer = () => {
    const name = newName.trim();

    if (!name || players.length >= 8) return;

    setPlayers(p => [...p, { id: uid(), name, score: 0 }]);
    setNewName('');
  };

  const removePlayer = (id: string) => {
    if (players.length <= 2) return;
    setPlayers(p => p.filter(x => x.id !== id));
  };

  const saveEdit = (id: string) => {
    if (editName.trim()) {
      setPlayers(p =>
        p.map(x => x.id === id ? { ...x, name: editName.trim() } : x)
      );
    }

    setEditing(null);
  };

  const toggleCategory = (cat: string) => {
    setCategories(p =>
      p.includes(cat)
        ? p.filter(x => x !== cat)
        : [...p, cat]
    );
  };

  const timeLabel = `00:${String(remaining).padStart(2, '0')}`;

  // TELA DE CONFIGURAÇÃO.
  if (phase === 'setup') {
    return (
      <main className="app setup">
        <header className="brand">
          <div className="brand-mark">A–Z</div>
          <div>
            <div className="eyebrow">JOGO DE VIAGEM</div>
            <h1>Jogo de Palavras</h1>
            <p>Uma letra, uma categoria e muita imaginação.</p>
          </div>
        </header>

        <section className="panel">
          <div className="section-title">
            <Users size={20} />
            <h2>Jogadores</h2>
            <span className="counter">{players.length}/8</span>
          </div>

          <div className="player-list">
            {players.map(p => (
              <div className="player-row" key={p.id}>
                <span className="avatar">
                  {p.name.slice(0, 1).toUpperCase()}
                </span>

                {editing === p.id ? (
                  <input
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveEdit(p.id)}
                    autoFocus
                  />
                ) : (
                  <strong>{p.name}</strong>
                )}

                <div className="row-actions">
                  {editing === p.id ? (
                    <button
                      className="icon-btn"
                      onClick={() => saveEdit(p.id)}
                      aria-label="Salvar"
                    >
                      <Check size={18} />
                    </button>
                  ) : (
                    <button
                      className="icon-btn"
                      onClick={() => {
                        setEditing(p.id);
                        setEditName(p.name);
                      }}
                      aria-label="Editar"
                    >
                      Editar
                    </button>
                  )}

                  <button
                    className="icon-btn muted"
                    disabled={players.length <= 2}
                    onClick={() => removePlayer(p.id)}
                    aria-label="Excluir"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="add-row">
            <input
              value={newName}
              maxLength={20}
              placeholder="Nome do jogador"
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addPlayer()}
            />

            <button
              className="add-btn"
              onClick={addPlayer}
              disabled={!newName.trim() || players.length >= 8}
            >
              <Plus size={18} /> Adicionar
            </button>
          </div>

          {players.length < 2 && (
            <small>Adicione pelo menos dois jogadores.</small>
          )}
        </section>

        <section className="panel">
          <div className="section-title">
            <Settings size={20} />
            <h2>Configurações</h2>
          </div>

          <h3>Categorias</h3>
          <p className="hint">
            Escolha as categorias que poderão aparecer durante a partida.
          </p>

          <div className="category-grid">
            {CATEGORIES.map(cat => (
              <label
                className={`category-chip ${categories.includes(cat) ? 'selected' : ''}`}
                key={cat}
              >
                <input
                  type="checkbox"
                  checked={categories.includes(cat)}
                  onChange={() => toggleCategory(cat)}
                />
                <span>{cat}</span>
              </label>
            ))}
          </div>

          <div className="setting-divider" />

          <h3>Tempo por jogada</h3>

          <div className="time-options">
            {TIMES.map(t => (
              <button
                key={t}
                className={seconds === t ? 'time-option active' : 'time-option'}
                onClick={() => setSeconds(t)}
              >
                {t}s
              </button>
            ))}
          </div>

          <div className="setting-divider" />

          <div className="sound-row">
            <div>
              <h3>Anúncios por voz</h3>
              <p className="hint">
                O celular anuncia jogadores, letras e categorias.
              </p>
            </div>

            <button
              className={`switch ${sound ? 'on' : ''}`}
              onClick={() => setSound(s => !s)}
              aria-label="Alternar voz"
            >
              <span />
            </button>
          </div>
        </section>

        <button
          className="primary start"
          disabled={players.length < 2 || !categories.length}
          onClick={beginGame}
        >
          COMEÇAR JOGO <Play size={20} fill="currentColor" />
        </button>

        <p className="footer-note">
          Recomendamos que um adulto controle o aplicativo durante a viagem.
        </p>
      </main>
    );
  }

  // TELA DE RESULTADO.
  if (phase === 'finished') {
    return (
      <main className="app result">
        <div className="result-icon">
          <Trophy size={42} />
        </div>

        <div className="eyebrow">PARTIDA ENCERRADA</div>
        <h1>Mandaram bem!</h1>
        <p className="result-sub">Confira a classificação final.</p>

        <section className="panel">
          <div className="rank-list">
            {sorted.map((p, i) => (
              <div
                className={`rank-row ${i === 0 ? 'winner' : ''}`}
                key={p.id}
              >
                <span className="rank-number">{i + 1}</span>
                <strong>{p.name}</strong>
                <b>{p.score} <small>pts</small></b>
              </div>
            ))}
          </div>
        </section>

        <button className="primary" onClick={restart}>
          <RotateCcw size={19} /> NOVA PARTIDA
        </button>

        <button
          className="secondary"
          onClick={() => setPhase('setup')}
        >
          <ArrowLeft size={18} /> VOLTAR À CONFIGURAÇÃO
        </button>
      </main>
    );
  }

  // TELA DE JOGO.
  return (
    <main className="app game">
      <header className="game-header">
        <div className="mini-brand">
          <span>A–Z</span> JOGO DE PALAVRAS
        </div>

        <button className="end-btn" onClick={endGame}>
          Encerrar <X size={16} />
        </button>
      </header>

      <section className="turn-card">
        <div className="turn-label">
          {phase === 'announcing' ? 'PREPARE-SE' : 'É A VEZ DE'}
        </div>

        <h1>{currentPlayer?.name}</h1>

        <div className="score-pill">
          {currentPlayer?.score ?? 0} pontos
        </div>
      </section>

      <section className="challenge-card">
        <div className="letter-wrap">
          <div className="letter-label">SUA LETRA</div>
          <div className="big-letter">{letter}</div>
        </div>

        <div className="category-wrap">
          <div className="category-label">CATEGORIA</div>
          <div className="category-name">{category}</div>
        </div>
      </section>

      <section className={`timer-card ${remaining <= 3 && phase === 'playing' ? 'urgent' : ''}`}>
        <div className="timer-top">
          <span><Clock3 size={17} /> TEMPO</span>

          <span>
            {phase === 'announcing'
              ? 'AGUARDANDO ANÚNCIO'
              : phase === 'paused'
                ? 'PAUSADO'
                : 'CONTAGEM REGRESSIVA'}
          </span>
        </div>

        <div className="timer-number">{timeLabel}</div>

        <div className="timer-track">
          <div
            className="timer-fill"
            style={{
              width: `${Math.max(0, remaining / seconds * 100)}%`
            }}
          />
        </div>
      </section>

      {phase === 'announcing' && (
        <div className="feedback" role="status">
          Aguarde o anúncio do próximo jogador...
        </div>
      )}

      {message && (
        <div className="feedback" role="status">
          {message}
        </div>
      )}

      <div className="answer-actions">
        <button
          className="answer-btn wrong"
          disabled={phase !== 'playing'}
          onClick={() => nextPlayer('error')}
        >
          <X size={25} strokeWidth={3} /> ERRADO
        </button>

        <button
          className="answer-btn right"
          disabled={phase !== 'playing'}
          onClick={correct}
        >
          <Check size={25} strokeWidth={3} /> CERTO
        </button>
      </div>

      <button
        className="pause-btn"
        disabled={phase === 'announcing'}
        onClick={pause}
      >
        {phase === 'paused' ? <Play size={19} /> : <Pause size={19} />}
        {phase === 'paused' ? 'CONTINUAR' : 'PAUSAR'}
      </button>

      <section className="scoreboard">
        <div className="scoreboard-heading">
          <h2>PLACAR</h2>
          <span>CLASSIFICAÇÃO</span>
        </div>

        {sorted.map((p, i) => (
          <div
            className={`score-row ${p.id === currentPlayer?.id ? 'current' : ''}`}
            key={p.id}
          >
            <span className="score-rank">{i + 1}</span>

            <span className="score-name">
              {p.name}
              {p.id === currentPlayer?.id && (
                <small> JOGANDO</small>
              )}
            </span>

            <strong>{p.score}</strong>
          </div>
        ))}
      </section>

      <div className="game-bottom">
        <span>
          <Volume2 size={15} /> Voz {sound ? 'ativada' : 'desativada'}
        </span>

        <button
          onClick={() =>
            announce(
              `É a vez de ${currentPlayer.name}. Letra ${letter}. Categoria ${category}.`
            )
          }
        >
          Repetir instruções
        </button>
      </div>
    </main>
  );
}
