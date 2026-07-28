import fs from "node:fs";
import path from "node:path";
import natural from "natural";

const classifierPath = path.resolve("classifier.json");
const trainingDataPath = path.resolve("training-data.json");

let classifier;

function trainClassifier() {
  const trainingData = JSON.parse(fs.readFileSync(trainingDataPath, "utf8"));
  const newClassifier = new natural.BayesClassifier();

  for (const example of trainingData) {
    newClassifier.addDocument(example.text.toLowerCase(), example.label);
  }

  newClassifier.train();
  newClassifier.save(classifierPath, (error) => {
    if (error) {
      console.error("Could not save classifier:", error);
    }
  });

  return newClassifier;
}

export async function loadClassifier() {
  if (!fs.existsSync(classifierPath)) {
    classifier = trainClassifier();
    console.log("Trained a new local message classifier.");
    return;
  }

  classifier = await new Promise((resolve, reject) => {
    natural.BayesClassifier.load(classifierPath, null, (error, loadedClassifier) => {
      if (error) reject(error);
      else resolve(loadedClassifier);
    });
  });

  console.log("Loaded the saved local message classifier.");
}

export function classifyMessage(text) {
  if (!classifier) {
    throw new Error("Classifier has not been loaded.");
  }

  const cleanedText = text.trim().toLowerCase();
  const results = classifier.getClassifications(cleanedText);

  if (results.length === 0) {
    return { label: "normal", confidence: 0 };
  }

  const best = results[0];
  const totalScore = results.reduce((sum, item) => sum + item.value, 0);
  const confidence = totalScore > 0 ? best.value / totalScore : 0;

  return {
    label: best.label,
    confidence
  };
}
