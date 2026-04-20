"use client"

import { ChangeEvent, FormEvent, useEffect, useState } from "react"

type Task = {
  completed: boolean
  id: number
  text: string
}

type StoredQuickFocusData = {
  focusMinutes?: string
  rewardText?: string
  tasks?: Task[]
}

const defaultMinutes = "25"
const defaultSeconds = 25 * 60
const storageKey = "quick-focus-data"

function isTask(task: unknown): task is Task {
  if (typeof task !== "object" || task === null) {
    return false
  }

  const possibleTask = task as Partial<Task>

  return (
    typeof possibleTask.completed === "boolean" &&
    typeof possibleTask.id === "number" &&
    typeof possibleTask.text === "string"
  )
}

function getStoredQuickFocusData() {
  const storedData = window.localStorage.getItem(storageKey)

  if (!storedData) {
    return null
  }

  try {
    const parsedData = JSON.parse(storedData) as StoredQuickFocusData

    return {
      focusMinutes:
        typeof parsedData.focusMinutes === "string"
          ? parsedData.focusMinutes
          : undefined,
      rewardText:
        typeof parsedData.rewardText === "string"
          ? parsedData.rewardText
          : undefined,
      tasks: Array.isArray(parsedData.tasks)
        ? parsedData.tasks.filter(isTask)
        : undefined,
    }
  } catch {
    return null
  }
}

function getSecondsFromMinutes(minutes: string) {
  const numberMinutes = Number(minutes)

  if (!Number.isFinite(numberMinutes) || numberMinutes < 1) {
    return 60
  }

  return Math.min(numberMinutes, 120) * 60
}

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )}`
}

function playFinishSound() {
  const browserWindow = window as Window &
    typeof globalThis & {
      webkitAudioContext?: typeof AudioContext
    }
  const AudioContextClass =
    browserWindow.AudioContext || browserWindow.webkitAudioContext

  if (!AudioContextClass) {
    return
  }

  const audioContext = new AudioContextClass()
  const oscillator = audioContext.createOscillator()
  const gainNode = audioContext.createGain()

  oscillator.connect(gainNode)
  gainNode.connect(audioContext.destination)

  oscillator.frequency.setValueAtTime(880, audioContext.currentTime)
  oscillator.type = "sine"
  gainNode.gain.setValueAtTime(0.2, audioContext.currentTime)
  gainNode.gain.exponentialRampToValueAtTime(
    0.01,
    audioContext.currentTime + 0.5
  )

  oscillator.start()
  oscillator.stop(audioContext.currentTime + 0.5)
}

export default function Page() {
  const [taskText, setTaskText] = useState("")
  const [tasks, setTasks] = useState<Task[]>([])
  const [focusMinutes, setFocusMinutes] = useState(defaultMinutes)
  const [rewardText, setRewardText] = useState("")
  const [durationSeconds, setDurationSeconds] = useState(defaultSeconds)
  const [secondsLeft, setSecondsLeft] = useState(defaultSeconds)
  const [isRunning, setIsRunning] = useState(false)
  const [timerWasStarted, setTimerWasStarted] = useState(false)
  const [isStorageReady, setIsStorageReady] = useState(false)

  const progressPercent =
    durationSeconds === 0
      ? 0
      : ((durationSeconds - secondsLeft) / durationSeconds) * 100
  const completedTasks = tasks.filter((task) => task.completed).length
  const pendingTasks = tasks.length - completedTasks
  const cleanReward = rewardText.trim()
  const rewardIsLocked = isRunning
  const rewardEarned =
    timerWasStarted &&
    cleanReward.length > 0 &&
    tasks.length > 0 &&
    pendingTasks === 0 &&
    secondsLeft > 0
  const rewardMissed =
    timerWasStarted &&
    cleanReward.length > 0 &&
    tasks.length > 0 &&
    pendingTasks > 0 &&
    secondsLeft === 0

  useEffect(() => {
    const loadStoredDataTimer = window.setTimeout(() => {
      const storedData = getStoredQuickFocusData()

      if (storedData?.tasks) {
        setTasks(storedData.tasks)
      }

      if (storedData?.focusMinutes) {
        const storedSeconds = getSecondsFromMinutes(storedData.focusMinutes)

        setFocusMinutes(storedData.focusMinutes)
        setDurationSeconds(storedSeconds)
        setSecondsLeft(storedSeconds)
      }

      if (storedData?.rewardText) {
        setRewardText(storedData.rewardText)
      }

      setIsStorageReady(true)
    }, 0)

    return () => window.clearTimeout(loadStoredDataTimer)
  }, [])

  useEffect(() => {
    if (!isStorageReady) {
      return
    }

    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        focusMinutes,
        rewardText,
        tasks,
      })
    )
  }, [focusMinutes, isStorageReady, rewardText, tasks])

  useEffect(() => {
    if (!isRunning || secondsLeft === 0) {
      return
    }

    const timer = window.setTimeout(() => {
      setSecondsLeft((currentSeconds) => {
        if (currentSeconds <= 1) {
          playFinishSound()
          setIsRunning(false)
          return 0
        }

        return currentSeconds - 1
      })
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [isRunning, secondsLeft])

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanText = taskText.trim()

    if (cleanText.length === 0) {
      return
    }

    setTasks((currentTasks) => [
      ...currentTasks,
      {
        completed: false,
        id: Date.now(),
        text: cleanText,
      },
    ])
    setTaskText("")
  }

  function deleteTask(taskId: number) {
    setTasks((currentTasks) =>
      currentTasks.filter((task) => task.id !== taskId)
    )
  }

  function toggleTask(taskId: number) {
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId ? { ...task, completed: !task.completed } : task
      )
    )
  }

  function changeFocusMinutes(event: ChangeEvent<HTMLInputElement>) {
    const nextMinutes = event.target.value
    const nextSeconds = getSecondsFromMinutes(nextMinutes)

    setFocusMinutes(nextMinutes)

    if (!isRunning) {
      setDurationSeconds(nextSeconds)
      setSecondsLeft(nextSeconds)
    }
  }

  function startTimer() {
    const nextSeconds = getSecondsFromMinutes(focusMinutes)

    setDurationSeconds(nextSeconds)
    setSecondsLeft(nextSeconds)
    setIsRunning(true)
    setTimerWasStarted(true)
  }

  function resetTimer() {
    const nextSeconds = getSecondsFromMinutes(focusMinutes)

    setDurationSeconds(nextSeconds)
    setSecondsLeft(nextSeconds)
    setIsRunning(false)
    setTimerWasStarted(false)
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-100 via-indigo-50 to-violet-100 px-3 py-5 text-slate-900 sm:px-4 sm:py-8">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="rounded-lg border border-indigo-100 bg-white p-5 shadow-lg shadow-indigo-100 sm:p-6">
          <p className="text-sm font-semibold tracking-wide text-indigo-600 uppercase">
            Estudio rapido
          </p>
          <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="bg-gradient-to-r from-indigo-700 via-blue-600 to-violet-600 bg-clip-text text-4xl font-bold text-transparent">
                QuickFocus
              </h1>
              <p className="mt-2 max-w-2xl text-base text-slate-600">
                Organiza tus tareas, elige tu tiempo de enfoque y empieza a
                trabajar sin distracciones.
              </p>
            </div>

            <div className="grid w-full grid-cols-2 gap-3 text-center sm:w-auto">
              <div className="rounded-lg bg-indigo-50 px-4 py-3">
                <p className="text-2xl font-bold text-indigo-700">
                  {pendingTasks}
                </p>
                <p className="text-xs font-medium text-slate-500">Pendientes</p>
              </div>
              <div className="rounded-lg bg-violet-50 px-4 py-3">
                <p className="text-2xl font-bold text-violet-700">
                  {completedTasks}
                </p>
                <p className="text-xs font-medium text-slate-500">
                  Completadas
                </p>
              </div>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-5">
          <div className="flex flex-col gap-6 lg:col-span-3">
            <form
              onSubmit={addTask}
              className="rounded-lg border border-indigo-100 bg-white p-5 shadow-lg shadow-indigo-100"
            >
              <label
                htmlFor="task"
                className="text-sm font-semibold text-slate-700"
              >
                Nueva tarea
              </label>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <input
                  id="task"
                  type="text"
                  value={taskText}
                  onChange={(event) => setTaskText(event.target.value)}
                  placeholder="Ej: leer el capitulo 2"
                  className="min-h-12 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-4 text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200"
                />
                <button
                  type="submit"
                  className="min-h-12 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 px-6 font-semibold text-white shadow-md shadow-indigo-200 hover:from-indigo-700 hover:to-blue-700"
                >
                  Agregar
                </button>
              </div>
            </form>

            <section className="rounded-lg border border-indigo-100 bg-white p-5 shadow-lg shadow-indigo-100">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-slate-800">
                  Lista de tareas
                </h2>
                <span className="rounded-lg bg-indigo-50 px-3 py-1 text-sm font-semibold text-indigo-700">
                  {pendingTasks} pendientes
                </span>
              </div>

              {tasks.length === 0 ? (
                <p className="mt-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-500">
                  Aun no hay tareas. Escribe una arriba para comenzar.
                </p>
              ) : (
                <ul className="mt-5 flex flex-col gap-3">
                  {tasks.map((task, index) => (
                    <li
                      key={task.id}
                      className={`flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between ${
                        task.completed
                          ? "border-violet-100 bg-violet-50"
                          : "border-indigo-100 bg-gradient-to-r from-white to-indigo-50"
                      }`}
                    >
                      <div className="flex w-full min-w-0 items-start gap-3 sm:items-center">
                        <label className="flex shrink-0 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={task.completed}
                            onChange={() => toggleTask(task.id)}
                            className="h-5 w-5 rounded border-indigo-300 text-indigo-600 accent-indigo-600"
                            aria-label={`Marcar tarea ${index + 1}`}
                          />
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold ${
                              task.completed
                                ? "bg-violet-100 text-violet-700"
                                : "bg-indigo-100 text-indigo-700"
                            }`}
                          >
                            {index + 1}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => toggleTask(task.id)}
                          className={`min-w-0 text-left text-sm font-medium break-words ${
                            task.completed
                              ? "text-slate-400 line-through"
                              : "text-slate-700"
                          }`}
                        >
                          {task.text}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        className="w-full shrink-0 rounded-lg bg-red-500 px-3 py-2 text-sm font-semibold text-white hover:bg-red-600 sm:w-auto"
                      >
                        Eliminar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-lg border border-indigo-100 bg-white p-6 shadow-lg shadow-indigo-100 lg:col-span-2">
            <p className="text-sm font-semibold tracking-wide text-indigo-600 uppercase">
              Temporizador
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-800">
              Enfoque personalizado
            </h2>

            <label
              htmlFor="minutes"
              className="mt-6 block text-sm font-semibold text-slate-700"
            >
              Tiempo para trabajar
            </label>
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3">
              <input
                id="minutes"
                type="number"
                min="1"
                max="120"
                value={focusMinutes}
                onChange={changeFocusMinutes}
                className="min-h-12 w-full rounded-lg border border-indigo-200 bg-white px-4 text-lg font-bold text-indigo-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
              <span className="text-sm font-semibold text-indigo-700">
                minutos
              </span>
            </div>

            <div className="mt-8 rounded-lg bg-gradient-to-br from-slate-900 via-indigo-900 to-blue-900 p-6 text-center shadow-lg shadow-indigo-200">
              <p className="text-sm font-semibold text-indigo-100">
                {secondsLeft === 0
                  ? "Tiempo terminado"
                  : isRunning
                    ? "Enfocate ahora"
                    : "Listo para iniciar"}
              </p>
              <p className="mt-3 text-5xl font-bold text-white sm:text-6xl">
                {formatTime(secondsLeft)}
              </p>
              <div className="mt-6 h-3 overflow-hidden rounded-lg bg-white">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-blue-300 to-violet-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <button
                type="button"
                onClick={startTimer}
                className="min-h-12 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 px-5 font-semibold text-white shadow-md shadow-indigo-200 hover:from-indigo-700 hover:to-blue-700"
              >
                Iniciar
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className="min-h-12 rounded-lg border border-slate-300 bg-white px-5 font-semibold text-slate-700 hover:bg-slate-100"
              >
                Reiniciar
              </button>
            </div>

            <section className="mt-6 rounded-lg border border-indigo-100 bg-indigo-50 p-4">
              <label
                htmlFor="reward"
                className="text-sm font-semibold text-slate-700"
              >
                Recompensa si completas todo a tiempo
              </label>
              <input
                id="reward"
                type="text"
                value={rewardText}
                onChange={(event) => setRewardText(event.target.value)}
                placeholder="Ej: 15 minutos de descanso"
                disabled={rewardIsLocked}
                className="mt-3 min-h-12 w-full rounded-lg border border-indigo-200 bg-white px-4 text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />

              {cleanReward.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-indigo-200 bg-white p-3 text-sm text-slate-500">
                  {rewardIsLocked
                    ? "La recompensa esta bloqueada mientras el tiempo esta corriendo."
                    : "Escribe una recompensa para motivarte durante el enfoque."}
                </p>
              ) : (
                <div
                  className={`mt-3 rounded-lg border p-3 ${
                    rewardEarned
                      ? "border-violet-200 bg-violet-50"
                      : rewardMissed
                        ? "border-red-100 bg-red-50"
                        : "border-slate-200 bg-white"
                  }`}
                >
                  <p
                    className={`text-sm font-semibold ${
                      rewardEarned
                        ? "text-violet-700"
                        : rewardMissed
                          ? "text-red-600"
                          : "text-indigo-700"
                    }`}
                  >
                    {rewardEarned
                      ? "Recompensa desbloqueada"
                      : rewardMissed
                        ? "Tiempo terminado"
                        : rewardIsLocked
                          ? "Recompensa bloqueada"
                          : "Recompensa pendiente"}
                  </p>
                  <p className="mt-1 text-sm break-words text-slate-600">
                    {cleanReward}
                  </p>
                  {rewardIsLocked ? (
                    <p className="mt-2 text-xs font-medium text-slate-500">
                      Se desbloquea cuando el temporizador termina o al
                      reiniciar.
                    </p>
                  ) : null}
                </div>
              )}
            </section>
          </section>
        </section>
      </section>
    </main>
  )
}
