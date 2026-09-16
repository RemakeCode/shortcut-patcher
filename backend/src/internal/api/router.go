package api

import (
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"gsp/backend/internal/storage"
)

const maxRequestBodyBytes = 2 << 20

type Server struct {
	store  *storage.Store
	logger *log.Logger
	mu     sync.Mutex
}

func NewRouter(store *storage.Store, logger *log.Logger) http.Handler {
	server := &Server{
		store:  store,
		logger: logger,
	}
	router := chi.NewRouter()
	router.Use(middleware.Recoverer)
	router.Use(server.cors)
	router.Use(middleware.Timeout(10 * time.Second))

	router.Route("/api/v1", func(router chi.Router) {
		router.Get("/state", Wrap(server.logger, server.getState))
		router.Post("/mappings/{shortcutAppId}", Wrap(server.logger, server.postMapping))
		router.Patch("/mappings/{shortcutAppId}", Wrap(server.logger, server.patchMapping))
		router.Delete("/mappings/{shortcutAppId}", Wrap(server.logger, server.deleteMapping))
		router.Patch("/settings", Wrap(server.logger, server.patchSettings))
	})
	return router
}

func (server *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(response http.ResponseWriter, request *http.Request) {
		origin := request.Header.Get("Origin")
		if origin == "https://steamloopback.host" {
			response.Header().Set("Access-Control-Allow-Origin", origin)
			response.Header().Set("Vary", "Origin")
			response.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			response.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		}
		if request.Method == http.MethodOptions {
			if origin != "" && origin != "https://steamloopback.host" {
				_ = writeJSON(response, http.StatusForbidden, errorResponse{Message: "origin is not allowed"})
				return
			}
			response.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(response, request)
	})
}
