package main

import (
	"context"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"gsp/backend/internal/api"
	"gsp/backend/internal/storage"
)

const (
	backendAddress       = "127.0.0.1:48212"
	deckySettingsDirEnv  = "DECKY_PLUGIN_SETTINGS_DIR"
	durableStateFileName = "state.json"
)

func main() {
	logger := log.New(os.Stdout, "[Game Shortcut Patcher][Backend] ", log.LstdFlags)
	settingsDirectory := os.Getenv(deckySettingsDirEnv)
	if settingsDirectory == "" {
		logger.Fatalf("%s is required", deckySettingsDirEnv)
	}
	stateFile := filepath.Join(settingsDirectory, durableStateFileName)

	listener, err := net.Listen("tcp", backendAddress)
	if err != nil {
		logger.Fatalf("listen on %s: %v", backendAddress, err)
	}

	store, err := storage.Open(stateFile)
	if err != nil {
		listener.Close()
		logger.Fatalf("open storage: %v", err)
	}
	server := &http.Server{
		Addr:              backendAddress,
		Handler:           api.NewRouter(store, logger),
		ReadHeaderTimeout: 5 * time.Second,
	}

	signals := make(chan os.Signal, 1)
	signal.Notify(signals, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(signals)

	serverErrors := make(chan error, 1)
	go func() {
		logger.Printf("listening on http://%s", backendAddress)
		serverErrors <- server.Serve(listener)
	}()

	select {
	case received := <-signals:
		logger.Printf("received %s; shutting down", received)
	case err := <-serverErrors:
		if err != nil && err != http.ErrServerClosed {
			logger.Printf("HTTP server failed: %v", err)
			os.Exit(1)
		}
		return
	}

	shutdownContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownContext); err != nil {
		logger.Printf("graceful shutdown failed: %v", err)
		_ = server.Close()
	}
	logger.Print("stopped")
}
