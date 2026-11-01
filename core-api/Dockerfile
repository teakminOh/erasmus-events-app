# Core API image (ADR-016, ADR-018). Build: docker build -t core-api ./core-api
FROM eclipse-temurin:17-jdk AS build
WORKDIR /app
# Dependencies first, so they are cached while only the source changes.
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline
COPY src src
# Tests run in CI before the image is built.
RUN ./mvnw -B -q -DskipTests package && cp target/core-api-*.jar app.jar

FROM eclipse-temurin:17-jre
RUN useradd --system --uid 10001 app
WORKDIR /app
COPY --from=build /app/app.jar app.jar
USER app
# Render's free and entry plans have 512 MB of memory (ADR-018).
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC -XX:TieredStopAtLevel=1"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
