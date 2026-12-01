package com.evision

import org.apache.spark.sql.{DataFrame, SparkSession}
import java.nio.charset.StandardCharsets
import java.nio.file.{Files, Path, Paths}

/**
 * Shared SparkSession factory and clean file-output helpers for EVision.
 *
 * Writes JSON arrays/objects using Java NIO instead of Hadoop FileOutputCommitter
 * so exports succeed reliably on Windows even when winutils.exe is absent.
 */
object SparkUtils {

  def createSparkSession(appName: String): SparkSession = {
    val spark = SparkSession.builder()
      .appName(appName)
      .master("local[*]")
      .config("spark.ui.enabled", "false")
      .config("spark.driver.host", "127.0.0.1")
      .config("spark.driver.bindAddress", "127.0.0.1")
      .config("spark.sql.shuffle.partitions", "16")
      .config("spark.sql.session.timeZone", "UTC")
      .getOrCreate()
    spark.sparkContext.setLogLevel("WARN")
    spark
  }

  /**
   * Resolves the EVision repository root regardless of whether sbt runs
   * inside `spark-scala/` or from the repository root.
   */
  def projectRoot: Path = {
    val cwd = Paths.get("").toAbsolutePath.normalize()
    if (Files.exists(cwd.resolve("data"))) cwd
    else if (Files.exists(cwd.getParent.resolve("data"))) cwd.getParent
    else cwd
  }

  def ensureParentDir(path: Path): Unit = {
    val parent = path.getParent
    if (parent != null && !Files.exists(parent)) {
      Files.createDirectories(parent)
    }
  }

  def writeJsonArray(df: DataFrame, outputPath: Path): Unit = {
    ensureParentDir(outputPath)
    val rows = df.toJSON.collect()
    val sb = new StringBuilder()
    sb.append("[\n")
    var i = 0
    while (i < rows.length) {
      sb.append("  ").append(rows(i))
      if (i < rows.length - 1) sb.append(",")
      sb.append("\n")
      i += 1
    }
    sb.append("]\n")
    Files.writeString(outputPath, sb.toString(), StandardCharsets.UTF_8)
    println(s"[EVision] Wrote ${rows.length} records -> ${outputPath.toAbsolutePath}")
  }

  def writeSingleJsonObject(df: DataFrame, outputPath: Path): Unit = {
    ensureParentDir(outputPath)
    val row = df.toJSON.head()
    Files.writeString(outputPath, row + "\n", StandardCharsets.UTF_8)
    println(s"[EVision] Wrote summary JSON -> ${outputPath.toAbsolutePath}")
  }

  def writeRawJson(content: String, outputPath: Path): Unit = {
    ensureParentDir(outputPath)
    Files.writeString(outputPath, content, StandardCharsets.UTF_8)
    println(s"[EVision] Wrote JSON -> ${outputPath.toAbsolutePath}")
  }
}
