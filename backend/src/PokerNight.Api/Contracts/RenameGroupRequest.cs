using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record RenameGroupRequest([Required, MaxLength(50)] string Name);
