# 🎮 Pokédex — Spring Boot

Un Pokédex complet et interactif développé avec **Spring Boot** et la **PokéAPI**, affichant les 1025 Pokémon avec leurs détails, évolutions, attaques et bien plus.

![Java](https://img.shields.io/badge/Java-21-orange?logo=openjdk)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.4.3-brightgreen?logo=springboot)
![PokéAPI](https://img.shields.io/badge/PokéAPI-v2-red?logo=pokemon)
![License](https://img.shields.io/badge/License-MIT-blue)

---

## ✨ Fonctionnalités

### 📋 Données Pokémon
- **1025 Pokémon** de la Génération I à IX
- Types, taille, poids, talents
- Statistiques de base avec barres visuelles
- Descriptions en français (fallback anglais)

### 🔄 Évolutions
- Chaînes d'évolution complètes avec sprites
- Conditions d'évolution détaillées : niveau, objet, échange, bonheur, moment de la journée, lieu, attaque connue...

### ⚔️ Attaques
- Liste complète des attaques apprises
- Groupées par méthode : Niveau, CT/CS, Tuteur, Œuf
- Triées par niveau puis par nom

### ✨ Shiny
- Toggle pour afficher les sprites shiny
- Artwork officiel normal et shiny

### 🎨 Design
- **Thème sombre / clair** avec toggle et persistance (localStorage)
- **Couleurs par type** avec dégradés pour les double-types
- Effet glassmorphism sur les cartes
- Watermarks Pokéball décoratifs
- Animations d'apparition en cascade

### 🔍 Recherche & Filtres
- Recherche par nom
- Filtre par type
- Filtre par génération (I à IX)
- Tri par numéro ou alphabétique (croissant/décroissant)

### 🎵 Sons
- Cri du Pokémon joué automatiquement à l'ouverture de la fiche

### ⭐ Favoris
- Système de favoris avec persistance localStorage
- Vue dédiée aux favoris

### 📜 Infinite Scroll
- Chargement progressif par lots de 40
- IntersectionObserver pour un scroll fluide et performant

---

## 🛠️ Stack technique

| Composant | Technologie |
|-----------|-------------|
| Backend | Java 21, Spring Boot 3.4.3 |
| HTTP Client | Spring WebFlux (WebClient) |
| Template | Thymeleaf |
| API externe | [PokéAPI v2](https://pokeapi.co/) |
| Cache | Spring Cache (in-memory) |
| Frontend | HTML5, CSS3, JavaScript vanilla |
| Build | Maven |

---

## 🚀 Installation & Lancement

### Prérequis
- **Java 21** ou supérieur
- **Maven 3.8+**

### Lancer le projet

```bash
# Cloner le repo
git clone https://github.com/dayr20/PoKeDeX.git
cd PoKeDeX

# Lancer avec Maven
./mvnw spring-boot:run
# ou si Maven est installé globalement
mvn spring-boot:run
```

L'application sera accessible sur **http://localhost:5555**

---

## 📁 Structure du projet

```
src/
├── main/
│   ├── java/com/pokedex/
│   │   ├── PokedexApplication.java      # Point d'entrée + @EnableCaching
│   │   ├── controller/
│   │   │   └── PokemonController.java   # API REST + page Thymeleaf
│   │   ├── model/
│   │   │   ├── Pokemon.java             # Record : données de base
│   │   │   └── PokemonDetail.java       # Record : détails, évolutions, attaques
│   │   └── service/
│   │       └── PokemonService.java      # Logique métier + appels PokéAPI
│   └── resources/
│       ├── application.properties        # Config (port 5555)
│       ├── templates/
│       │   └── index.html               # Template Thymeleaf
│       └── static/
│           ├── css/style.css            # Styles + thèmes + animations
│           └── js/app.js               # Logique frontend
```

---

## 🔌 API Endpoints

| Méthode | Route | Description |
|---------|-------|-------------|
| `GET` | `/` | Page principale (Thymeleaf) |
| `GET` | `/api/pokemon?offset=0&limit=40` | Liste de Pokémon par lot |
| `GET` | `/api/pokemon/{id}` | Détail complet d'un Pokémon |

---

## 📸 Aperçu

> *Le Pokédex affiche les Pokémon sous forme de cartes avec des couleurs correspondant à leurs types. Cliquer sur une carte ouvre une fiche détaillée avec les stats, évolutions, attaques et le cri du Pokémon.*

---

## 📝 License

MIT — Libre d'utilisation et de modification.

---

Développé avec ❤️ en utilisant [Spring Boot](https://spring.io/projects/spring-boot) et [PokéAPI](https://pokeapi.co/)
