package app.photosorter.phoneai

import android.Manifest
import android.content.ContentResolver
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.media.ExifInterface
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.MediaStore.Images.Media
import java.io.File
import java.io.IOException

/** Copies, counts and trashes photos in Android's own photo list, which every gallery app reads. */
class Gallery(private val context: Context) {
  private val resolver: ContentResolver = context.contentResolver

  private fun photo(id: String): Uri = ContentUris.withAppendedId(Media.EXTERNAL_CONTENT_URI, id.toLong())

  /** Android refuses very long lists. */
  fun count(ids: List<String>, inTrash: Boolean): Int = ids.chunked(500).sumOf { part ->
    val query = Bundle().apply {
      putString(ContentResolver.QUERY_ARG_SQL_SELECTION, "${Media._ID} IN (${part.joinToString { "?" }})")
      putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, part.toTypedArray())
      putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, if (inTrash) MediaStore.MATCH_ONLY else MediaStore.MATCH_EXCLUDE)
    }
    resolver.query(Media.EXTERNAL_CONTENT_URI, arrayOf(Media._ID), query, null)?.use { it.count } ?: 0
  }

  /** Place and time zone from the notes the camera put in the file. The picture itself is not decoded. */
  fun places(ids: List<String>): List<Map<String, Any?>> = ids.mapNotNull { id ->
    try {
      resolver.openInputStream(withPlace(photo(id)))?.use { file ->
        val notes = ExifInterface(file)
        val place = FloatArray(2)
        val found = notes.getLatLong(place)
        mapOf(
          "id" to id,
          "lat" to if (found) place[0].toDouble() else null,
          "lon" to if (found) place[1].toDouble() else null,
          "zone" to notes.getAttribute(ExifInterface.TAG_OFFSET_TIME_ORIGINAL),
        )
      }
    } catch (e: Exception) {
      null // Gone or damaged. One photo less to learn from.
    }
  }

  fun copy(id: String, album: String): Map<String, String> {
    val from = photo(id)
    val (name, type, modified) = read(from, Media.DISPLAY_NAME, Media.MIME_TYPE, Media.DATE_MODIFIED)
    val values = ContentValues().apply {
      put(Media.DISPLAY_NAME, name)
      put(Media.MIME_TYPE, type)
      put(Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/$album")
      put(Media.IS_PENDING, 1) // Hidden from gallery apps until it is complete.
    }
    val to = resolver.insert(Media.EXTERNAL_CONTENT_URI, values) ?: throw IOException("Android gave no place for the copy")
    try {
      val source = resolver.openInputStream(withPlace(from)) ?: throw IOException("Cannot open the photo")
      val target = resolver.openOutputStream(to) ?: throw IOException("Cannot write the copy")
      source.use { input -> target.use { input.copyTo(it) } }
      // Android drops the date taken when the file is much newer than the photo, and the copy would show up under today.
      File(read(to, Media.DATA)[0]).setLastModified(modified.toLong() * 1000)
      resolver.update(to, ContentValues().apply { put(Media.IS_PENDING, 0) }, null, null)
      return mapOf("id" to ContentUris.parseId(to).toString(), "albumId" to read(to, Media.BUCKET_ID)[0])
    } catch (e: Exception) {
      resolver.delete(to, null, null) // Only the unfinished copy.
      throw e
    }
  }

  /** Android lets an app trash what it made itself without asking. For any other photo it refuses, and that photo stays. */
  fun trashOwn(ids: List<String>): Int = ids.count { id ->
    try {
      resolver.update(photo(id), ContentValues().apply { put(Media.IS_TRASHED, 1) }, null, null) > 0
    } catch (e: SecurityException) {
      false
    }
  }

  /** Where these photos are now. Photos that are gone are left out. */
  fun spots(ids: List<String>): List<Map<String, String>> = ids.mapNotNull { id ->
    try {
      val (folder, name, path) = read(photo(id), Media.RELATIVE_PATH, Media.DISPLAY_NAME, Media.DATA)
      mapOf("id" to id, "folder" to folder, "name" to name, "uri" to Uri.fromFile(File(path)).toString())
    } catch (e: IOException) {
      null
    }
  }

  /** Renames the file into another folder. Android keeps its number, date and place, and refuses unless the user said yes. */
  fun moveTo(id: String, folder: String, name: String?) {
    val values = ContentValues().apply {
      put(Media.RELATIVE_PATH, folder)
      if (name != null) put(Media.DISPLAY_NAME, name)
    }
    if (resolver.update(photo(id), values, null, null) == 0) throw IOException("The photo is gone")
  }

  /** Without this, Android takes the place out of the copy. */
  private fun withPlace(uri: Uri): Uri =
    if (context.checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) == PackageManager.PERMISSION_GRANTED) MediaStore.setRequireOriginal(uri) else uri

  private fun read(uri: Uri, vararg columns: String): List<String> =
    resolver.query(uri, columns, null, null)?.use { row ->
      if (row.moveToFirst()) columns.indices.map { row.getString(it) ?: "" } else null
    } ?: throw IOException("The photo is gone")
}
