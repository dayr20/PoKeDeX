# ===== Stage 1: Build =====
FROM maven:3.9-eclipse-temurin-21-alpine AS build

WORKDIR /app

# Copy pom.xml first for dependency caching
COPY pom.xml .
RUN mvn dependency:go-offline -B

# Copy source and build
COPY src ./src
RUN mvn clean package -DskipTests -B

# ===== Stage 2: Runtime =====
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

# Add non-root user for security
RUN addgroup -S pokedex && adduser -S pokedex -G pokedex

# Copy the built jar
COPY --from=build /app/target/*.jar app.jar

# Own files as non-root user
RUN chown -R pokedex:pokedex /app
USER pokedex

# Expose port
EXPOSE 5555

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5555/ || exit 1

# Run the application
ENTRYPOINT ["java", "-jar", "app.jar"]
