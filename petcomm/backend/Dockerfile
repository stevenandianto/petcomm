# Build
FROM golang:1.22-alpine AS build
WORKDIR /app
COPY go.mod ./
RUN go mod download || true
COPY . .
RUN go mod tidy && CGO_ENABLED=0 go build -o /petcomm-api ./cmd/api

# Run
FROM alpine:3.20
RUN apk add --no-cache ca-certificates
COPY --from=build /petcomm-api /petcomm-api
EXPOSE 8080
ENTRYPOINT ["/petcomm-api"]
