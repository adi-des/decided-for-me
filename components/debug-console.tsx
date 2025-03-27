"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { X } from "lucide-react"

interface LogEntry {
  type: "log" | "error" | "warn"
  message: string
  timestamp: Date
}

export default function DebugConsole() {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    // Store original console methods
    const originalConsoleLog = console.log
    const originalConsoleError = console.error
    const originalConsoleWarn = console.warn

    // Override console methods
    console.log = (...args) => {
      originalConsoleLog(...args)
      setLogs((prevLogs) => [
        ...prevLogs,
        {
          type: "log",
          message: args.map((arg) => (typeof arg === "object" ? JSON.stringify(arg) : String(arg))).join(" "),
          timestamp: new Date(),
        },
      ])
    }

    console.error = (...args) => {
      originalConsoleError(...args)
      setLogs((prevLogs) => [
        ...prevLogs,
        {
          type: "error",
          message: args.map((arg) => (typeof arg === "object" ? JSON.stringify(arg) : String(arg))).join(" "),
          timestamp: new Date(),
        },
      ])
    }

    console.warn = (...args) => {
      originalConsoleWarn(...args)
      setLogs((prevLogs) => [
        ...prevLogs,
        {
          type: "warn",
          message: args.map((arg) => (typeof arg === "object" ? JSON.stringify(arg) : String(arg))).join(" "),
          timestamp: new Date(),
        },
      ])
    }

    // Restore original console methods on cleanup
    return () => {
      console.log = originalConsoleLog
      console.error = originalConsoleError
      console.warn = originalConsoleWarn
    }
  }, [])

  const clearLogs = () => {
    setLogs([])
  }

  if (!isVisible) {
    return (
      <Button
        className="fixed bottom-4 right-4 z-50 bg-blue-500 hover:bg-blue-600"
        onClick={() => setIsVisible(true)}
      >
        Show Debug Console
      </Button>
    )
  }

  return (
    <Card className="fixed bottom-4 right-4 z-50 w-96 max-h-96 overflow-hidden shadow-lg">
      <CardHeader className="p-3 flex flex-row items-center justify-between bg-muted/50">
        <CardTitle className="text-sm">Debug Console</CardTitle>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={clearLogs} className="h-7 px-2">
            Clear
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setIsVisible(false)} className="h-7 px-2">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0 max-h-80 overflow-y-auto">
        <div className="text-xs font-mono">
          {logs.length === 0 ? (
            <div className="p-3 text-muted-foreground">No logs yet</div>
          ) : (
            <div>
              {logs.map((log, index) => (
                <div
                  key={index}
                  className={`p-2 border-b ${
                    log.type === "error"
                      ? "bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-300"
                      : log.type === "warn"
                      ? "bg-yellow-50 dark:bg-yellow-950/20 text-yellow-800 dark:text-yellow-300"
                      : "text-foreground"
                  }`}
                >
                  <div className="text-[10px] text-muted-foreground">
                    {log.timestamp.toLocaleTimeString()}
                  </div>
                  <div className="whitespace-pre-wrap break-words">{log.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
} 